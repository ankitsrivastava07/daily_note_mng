package com.dailynote.authentication.auth.service;

import com.dailynote.authentication.auth.dto.LoginRequest;
import com.dailynote.authentication.auth.dto.RefreshTokenRequest;
import com.dailynote.authentication.auth.dto.RefreshTokenResponse;
import com.dailynote.authentication.auth.dto.LoginResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;

@Service
public class AuthService {

    private static final Logger log =
            LoggerFactory.getLogger(AuthService.class);

    private final AuthenticationManager authenticationManager;
    private final JwtService jwtService;
    private final RefreshTokenService refreshTokenService;

    public AuthService(
            AuthenticationManager authenticationManager,
            JwtService jwtService,
            RefreshTokenService refreshTokenService) {

        this.authenticationManager = authenticationManager;
        this.jwtService = jwtService;
        this.refreshTokenService = refreshTokenService;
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

        String userId = authentication.getName();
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
                jwtService.getAccessExpiration() / 1000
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

}
