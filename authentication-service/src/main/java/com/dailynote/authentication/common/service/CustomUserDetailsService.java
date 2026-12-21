package com.dailynote.authentication.common.service;

import com.dailynote.authentication.users.entity.Users;
import com.dailynote.authentication.users.repo.UserRepository;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
public class CustomUserDetailsService implements UserDetailsService {

    private static final Logger log =
            LoggerFactory.getLogger(CustomUserDetailsService.class);

    private final UserRepository userRepository;

    public CustomUserDetailsService(UserRepository userRepository) {
        this.userRepository = userRepository;
    }

    @Override
    public UserDetails loadUserByUsername(String email)
            throws UsernameNotFoundException {

        log.info("Loading user for authentication: {}", email);

        Users user = userRepository.findByEmail(email)
                .orElseThrow(() -> {
                    log.info("User not found for email: {}", email);
                    return new UsernameNotFoundException(
                            "User not found: " + email
                    );
                });

        String role = user.getRole();

        if (role == null || role.isBlank()) {
            throw new UsernameNotFoundException(
                    "User role is not configured"
            );
        }

        String authority = role.startsWith("ROLE_")
                ? role
                : "ROLE_" + role;

        log.info("User loaded successfully: {}", email);

        return org.springframework.security.core.userdetails.User
                .withUsername(user.getId() + "_##_" + user.getName())
                .password(user.getPassword())
                .authorities(List.of(
                        new SimpleGrantedAuthority(authority)
                ))
                .disabled(!user.isEnabled())
                .build();
    }
}