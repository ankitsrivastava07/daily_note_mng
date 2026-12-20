package com.dailynote.authentication.users.service;

import com.dailynote.authentication.auth.dto.LoginResponse;
import com.dailynote.authentication.auth.service.JwtService;
import com.dailynote.authentication.auth.service.RefreshTokenService;
import com.dailynote.authentication.common.exception.exception.EmailAlreadyExistException;
import com.dailynote.authentication.users.dto.ApiResponse;
import com.dailynote.authentication.users.dto.RegisterResponse;
import com.dailynote.authentication.users.entity.Quotation;
import com.dailynote.authentication.users.entity.RegisterRequest;
import com.dailynote.authentication.users.entity.Users;
import com.dailynote.authentication.users.repo.UserRepository;
import com.dailynote.authentication.users.util.SecurityUtils;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.ObjectMapper;

import java.time.LocalDateTime;
import java.util.Map;
import java.util.UUID;

import static com.dailynote.authentication.common.util.AuthConstant.EMAIL_ALREADY_REGISTERED;

@Service
public class UserService {

    private static final Logger log =
            LoggerFactory.getLogger(UserService.class);

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final MongoTemplate mongoTemplate;
    private final JwtService jwtService;
    private final RefreshTokenService refreshTokenService;

    public UserService(UserRepository userRepository,
                       PasswordEncoder passwordEncoder,
                       MongoTemplate mongoTemplate,
                       JwtService jwtService,
                       RefreshTokenService refreshTokenService) {
        this.userRepository = userRepository;
        this.mongoTemplate = mongoTemplate;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.refreshTokenService = refreshTokenService;
    }

    public LoginResponse registerUser(RegisterRequest request) {
        log.info("User registration request received");
        String email = request.getEmail().trim().toLowerCase();
        if (userRepository.existsByEmailIgnoreCase(email)) {
            log.info("User registration rejected because email already exists");
            throw new EmailAlreadyExistException(EMAIL_ALREADY_REGISTERED);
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

        return new LoginResponse(
                jwtService.generateAccessToken(request.getEmail()),
                refreshTokenService.createRefreshToken(request.getEmail()),
                "Bearer",
                savedUser.getId(),
                jwtService.getAccessExpiration() / 1000);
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

    public void contact(Map<String, Object> payload) {
        ObjectMapper mapper = new ObjectMapper();
        Quotation quotation =
                mapper
                        .convertValue(payload, Quotation.class);
        mongoTemplate.save(quotation);
    }
}
