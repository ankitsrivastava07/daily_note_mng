package com.dailynote.authentication.users.controller;

import com.dailynote.authentication.auth.dto.LoginResponse;
import com.dailynote.authentication.users.dto.ApiResponse;
import com.dailynote.authentication.users.dto.RegisterResponse;
import com.dailynote.authentication.users.entity.RegisterRequest;
import com.dailynote.authentication.users.service.UserService;

import jakarta.validation.Valid;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.context.annotation.RequestScope;

import java.util.Map;

@RestController
@RequestMapping("/api/user")
public class UserController {
    private Logger log = LoggerFactory.getLogger(UserController.class);
    private final UserService userService;

    public UserController(UserService userService) {
        this.userService = userService;
    }

    @PostMapping("/register")
    public ResponseEntity<LoginResponse> register(
            @Valid @RequestBody RegisterRequest request) {

        log.debug("REST request to save Register : {}", request);
        LoginResponse response = userService.registerUser(request);
        return ResponseEntity
                .status(HttpStatus.CREATED)
                .body(response);
    }

    @GetMapping("/verify-email")
    public ResponseEntity<ApiResponse> verifyEmail(
            @RequestParam("token") String token) {

        log.info("Email verification request received");
        ApiResponse apiResponse = userService.verifyEmail(token);
        return new ResponseEntity<>(apiResponse, HttpStatus.OK);
    }

    @PostMapping("/contact")
    public ResponseEntity<ApiResponse> contact(@RequestBody Map<String, Object> payload) {
        userService.contact(payload);
        ApiResponse apiResponse = new ApiResponse();
        apiResponse.setMessage("Your message has been sent successfully!");
        apiResponse.setSuccess(true);
        return new ResponseEntity<>(apiResponse, HttpStatus.OK);
    }

  /*  @GetMapping
    public ResponseEntity<ApiResponse> getUser(@AuthenticationPrincipal Jwt jwt) {

    }*/

    @GetMapping("/test")
    public String test() {
        return "JWT authentication successful";
    }
}
