package com.dailynote.authentication.users.controller;

import com.dailynote.authentication.users.dto.ApiResponse;
import com.dailynote.authentication.users.dto.LoginRequest;
import com.dailynote.authentication.users.dto.RegisterResponse;
import com.dailynote.authentication.users.entity.RegisterRequest;
import com.dailynote.authentication.users.service.UserService;

import jakarta.validation.Valid;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/auth")
public class UserController {
    private Logger log = LoggerFactory.getLogger(UserController.class);
    private final UserService userService;

    public UserController(UserService userService) {
        this.userService = userService;
    }

    @PostMapping("/register")
    public ResponseEntity<RegisterResponse> register(
            @Valid @RequestBody RegisterRequest request) {

        log.debug("REST request to save Register : {}", request);
        RegisterResponse response = userService.registerUser(request);
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    @PostMapping("/login")
    public ResponseEntity<ApiResponse> login(@RequestBody @Valid LoginRequest request) {
        log.debug("REST request to save Login : {}", request);
        ApiResponse apiResponse = userService.loginUser(request);
        return new ResponseEntity<>(apiResponse, HttpStatus.OK);
    }

    @GetMapping("/verify-email")
    public ResponseEntity<ApiResponse> verifyEmail(
            @RequestParam("token") String token) {

        log.info("Email verification request received");
        ApiResponse apiResponse = userService.verifyEmail(token);
        return new ResponseEntity<>(apiResponse, HttpStatus.OK);
    }

    @PostMapping("/logout")
    public ResponseEntity<ApiResponse> logout(
            @AuthenticationPrincipal Jwt jwt) {
        log.info("Logout request received");
        userService.logout(jwt);
        ApiResponse response = new ApiResponse();
        response.setMessage("Logout successful");
        return ResponseEntity.ok(response);
    }

    @GetMapping("/test")
    public String test() {
        return "JWT authentication successful";
    }
}
