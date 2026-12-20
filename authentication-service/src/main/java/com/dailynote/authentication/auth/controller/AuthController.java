package com.dailynote.authentication.auth.controller;

import com.dailynote.authentication.auth.dto.RefreshTokenRequest;
import com.dailynote.authentication.auth.dto.RefreshTokenResponse;
import com.dailynote.authentication.auth.service.AuthService;
import com.dailynote.authentication.auth.dto.LoginRequest;
import com.dailynote.authentication.auth.dto.LoginResponse;
import com.dailynote.authentication.users.dto.ApiResponse;
import com.dailynote.authentication.users.entity.RegisterRequest;
import jakarta.validation.Valid;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private static final Logger log = LoggerFactory.getLogger(AuthController.class);
    private final AuthService authService;

    public AuthController(AuthService authService) {
        this.authService = authService;
    }

    @PostMapping("/login")
    public ResponseEntity<LoginResponse> login(@Valid @RequestBody LoginRequest request) {
        log.info("Login request received");
        LoginResponse response = authService.login(request);
        log.info("Login completed successfully");
        return ResponseEntity.ok(response);
    }

    @PostMapping("/refresh-token")
    public ResponseEntity<RefreshTokenResponse> refreshToken(@Valid @RequestBody RefreshTokenRequest request) {
        log.info("Refresh token request received");
        RefreshTokenResponse response = authService.refreshToken(request);
        log.info("Refresh token request completed successfully");
        return ResponseEntity.ok(response);
    }

    @PostMapping("/logout")
    public ResponseEntity<ApiResponse> logout(@AuthenticationPrincipal Jwt jwt) {
        log.info("Logout request received");
        authService.logout(jwt);
        ApiResponse response = new ApiResponse();
        response.setMessage("Logout successful");
        response.setSuccess(Boolean.TRUE);
        return ResponseEntity.ok(response);
    }
}
