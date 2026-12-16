package com.dailynote.authentication.auth.service;

import java.time.Instant;
import java.util.UUID;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.stereotype.Service;

@Service
public class JwtService {

    private static final Logger log =
            LoggerFactory.getLogger(JwtService.class);

    private final JwtEncoder jwtEncoder;

    @Value("${JWT_ACCESS_EXPIRATION:900000}")
    private long accessExpiration;

    @Value("${JWT_REFRESH_EXPIRATION:604800000}")
    private long refreshExpiration;

    @Value("${JWT_ISSUER:daily-note-auth}")
    private String issuer;

    public JwtService(JwtEncoder jwtEncoder) {
        this.jwtEncoder = jwtEncoder;
    }

    public String generateAccessToken(String userId) {

        log.info("Generating access token for userId: {}", userId);

        Instant now = Instant.now();

        JwtClaimsSet claims = JwtClaimsSet.builder()
                .issuer(issuer)
                .subject(userId)
                .issuedAt(now)
                .expiresAt(now.plusMillis(accessExpiration))
                .id(UUID.randomUUID().toString())
                .claim("token_type", "access")
                .build();

        String token = jwtEncoder.encode(
                JwtEncoderParameters.from(claims)
        ).getTokenValue();

        log.info("Access token generated successfully for userId: {}", userId);

        return token;
    }

    public String generateRefreshToken(String userId) {

        log.info("Generating refresh token for userId: {}", userId);

        Instant now = Instant.now();

        JwtClaimsSet claims = JwtClaimsSet.builder()
                .issuer(issuer)
                .subject(userId)
                .issuedAt(now)
                .expiresAt(now.plusMillis(refreshExpiration))
                .id(UUID.randomUUID().toString())
                .claim("token_type", "refresh")
                .build();

        String token = jwtEncoder.encode(
                JwtEncoderParameters.from(claims)
        ).getTokenValue();

        log.info("Refresh token generated successfully for userId: {}", userId);

        return token;
    }

    public long getAccessExpiration() {
        return accessExpiration;
    }

    public long getRefreshExpiration() {
        return refreshExpiration;
    }
}
