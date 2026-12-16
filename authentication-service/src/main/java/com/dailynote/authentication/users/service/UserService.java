package com.dailynote.authentication.users.service;

import com.dailynote.authentication.users.dto.ApiResponse;
import com.dailynote.authentication.users.dto.LoginRequest;
import com.dailynote.authentication.users.dto.LoginResponse;
import com.dailynote.authentication.users.dto.RegisterResponse;
import com.dailynote.authentication.users.entity.RegisterRequest;
import com.dailynote.authentication.users.entity.Users;
import com.dailynote.authentication.users.repo.UserRepository;
import com.dailynote.authentication.users.util.SecurityUtils;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jose.jws.SignatureAlgorithm;
import org.springframework.security.oauth2.jwt.*;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.UUID;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;

@Service
public class UserService {

    @Value("${TOKEN_EXPIRARY_TIME}")
    private byte TOKEN_EXPIRY_TIME;

    private static final Logger log =
            LoggerFactory.getLogger(UserService.class);

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtEncoder jwtEncoder;
    private final StringRedisTemplate stringRedisTemplate;

    public UserService(UserRepository userRepository,
                       PasswordEncoder passwordEncoder,
                       JwtEncoder jwtEncoder,
                       StringRedisTemplate stringRedisTemplate) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtEncoder = jwtEncoder;
        this.stringRedisTemplate = stringRedisTemplate;
    }

    public RegisterResponse registerUser(RegisterRequest request) {
        log.info("User registration request received");
        String email = request.getEmail().trim().toLowerCase();
        if (userRepository.existsByEmailIgnoreCase(email)) {
            log.info("User registration rejected because email already exists");
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Email is already registered"
            );
        }

        String encodedPassword =
                passwordEncoder.encode(request.getPassword());
        String token = UUID.randomUUID().toString();
        Users user = new Users(
                request.getName().trim(),
                email,
                encodedPassword,
                "USER",
                true
        );
        user.setEmailVerificationToken(SecurityUtils.sha256(token));
        user.setEmailVerificationTokenExpiry(
                LocalDateTime.now().plusHours(24)
        );
        Users savedUser = userRepository.save(user);
        log.info("User registration completed successfully");
        return new RegisterResponse(
                savedUser.getId(),
                savedUser.getName(),
                savedUser.getEmail(),
                savedUser.getRole()
        );
    }

    public ApiResponse loginUser(LoginRequest request) {
        log.info("User login request received");
        String email = request.getEmail().trim().toLowerCase();
        Users user = userRepository.findByEmail(email)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.UNAUTHORIZED,
                        "Invalid email or password"
                ));
        ApiResponse response = new ApiResponse();
        if (!Boolean.TRUE.equals(user.getEmailverified())) {
            response.setSuccess(false);
            response.setMessage("Please verify your email before login");
            log.info("Login rejected: Email not verified for userId: {}", user.getId());
            return response;
        }

        if (!user.isEnabled()
                || !passwordEncoder.matches(
                request.getPassword(), user.getPassword())) {

            log.info("User login rejected due to invalid credentials");
            throw new ResponseStatusException(
                    HttpStatus.UNAUTHORIZED,
                    "Invalid email or password"
            );
        }

        Instant issuedAt = Instant.now();
        Instant expiresAt = issuedAt.plus(TOKEN_EXPIRY_TIME, ChronoUnit.MINUTES);
        JwtClaimsSet claims = JwtClaimsSet.builder()
                .issuer("daily-note-auth")
                .issuedAt(issuedAt)
                .expiresAt(expiresAt)
                .subject(user.getId())
                .claim("email", user.getEmail())
                .claim("role", user.getRole())
                .build();

        JwsHeader header = JwsHeader.with(SignatureAlgorithm.RS256)
                .build();

        String accessToken = jwtEncoder.encode(
                JwtEncoderParameters.from(header, claims)
        ).getTokenValue();

        log.info("User login completed successfully");
        response.setData(new LoginResponse(
                accessToken,
                "Bearer",
                900,
                user.getId(),
                user.getName(),
                user.getEmail(),
                user.getRole()
        ));
        response.setSuccess(true);
        response.setMessage("Login completed successfully");
        return response;
    }

    public ApiResponse verifyEmail(String token) {
        log.info("Email verification request received");
        ApiResponse response = new ApiResponse();
        String hashToken = SecurityUtils.sha256(token);

        Users user = userRepository.findByEmailVerificationToken(hashToken)
                .orElseThrow(() ->
                        new IllegalStateException("Invalid verification token"));

        if (user.getEmailVerificationTokenExpiry() != null &&
                user.getEmailVerificationTokenExpiry().isAfter(LocalDateTime.now())) {

            user.setEmailverified(true);
            user.setEmailVerificationTokenExpiry(null);
            user.setEmailVerificationToken(null);
            userRepository.save(user);
            response.setMessage("Successfully verified");
            response.setSuccess(true);
            log.info("Email verified successfully for userId: {}", user.getId());
            return response;
        }

        user.setEmailVerificationToken(null);
        user.setEmailVerificationTokenExpiry(null);
        userRepository.save(user);

        response.setMessage("Verification token has expired");
        response.setSuccess(false);
        log.info("Email verification token expired for userId: {}", user.getId());
        return response;
    }

    public void logout(Jwt jwt) {
        Instant expiry = jwt.getExpiresAt();

        if (expiry == null) {
            return;
        }

        long ttl = Duration.between(
                Instant.now(), expiry
        ).getSeconds();

        if (ttl > 0) {
            String tokenHash = hashToken(jwt.getTokenValue());
            stringRedisTemplate.opsForValue().set(
                    "blacklisted-token:" + tokenHash,
                    "revoked",
                    Duration.ofSeconds(ttl)
            );
            log.info("JWT token successfully blacklisted");
        }
    }

    private String hashToken(String token) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] hash = digest.digest(token.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(hash);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 algorithm unavailable", e);
        }
    }
}
