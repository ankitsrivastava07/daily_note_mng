package com.dailynote.authentication.auth.service;

import com.dailynote.authentication.auth.dto.LoginRequest;
import com.dailynote.authentication.auth.dto.RefreshTokenRequest;
import com.dailynote.authentication.auth.dto.RefreshTokenResponse;
import com.dailynote.authentication.auth.dto.LoginResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Duration;
import java.time.Instant;
import java.util.HexFormat;

@Service
public class AuthService {

    private static final Logger log =
            LoggerFactory.getLogger(AuthService.class);

    private final AuthenticationManager authenticationManager;
    private final RefreshTokenService refreshTokenService;
    private final StringRedisTemplate stringRedisTemplate;
    private final JwtService jwtService;

    public AuthService(RefreshTokenService refreshTokenService,
                       StringRedisTemplate stringRedisTemplate,
                       AuthenticationManager authenticationManager,
                       JwtService jwtService) {

        this.refreshTokenService = refreshTokenService;
        this.stringRedisTemplate = stringRedisTemplate;
        this.authenticationManager = authenticationManager;
        this.jwtService = jwtService;
    }

    public LoginResponse login(LoginRequest request) {
        log.info("Authenticating user login request");
        Authentication authentication =
                authenticationManager.authenticate(
                        new UsernamePasswordAuthenticationToken(
                                request.getEmail(),
                                request.getPassword()
                        )
                );

        String userId = authentication.getName().split("_##_")[0];
        log.info("User authenticated successfully: {}", userId);

        String accessToken =
                jwtService.generateAccessToken(userId);

        String refreshToken =
                refreshTokenService.createRefreshToken(userId);

        log.info("Login tokens generated successfully for userId: {}", request.getEmail());
        return new LoginResponse(
                accessToken,
                refreshToken,
                "Bearer", userId,
                jwtService.getAccessExpiration() / 1000,
                authentication.getName().split("_##_")[1]
        );
    }

    public RefreshTokenResponse refreshToken(RefreshTokenRequest request) {
        log.info("Refresh token request received");
        RefreshTokenResponse response =
                refreshTokenService.refreshToken(
                        request.getRefreshToken()
                );

        log.info("Refresh token request completed successfully");
        return response;
    }

    public void logout(Jwt jwt) {
        log.info("Logout request received");
        jwt.getExpiresAt();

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
