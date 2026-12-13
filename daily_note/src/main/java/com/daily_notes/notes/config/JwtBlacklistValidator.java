package com.daily_notes.notes.config;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HexFormat;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.security.oauth2.core.OAuth2Error;
import org.springframework.security.oauth2.core.OAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2TokenValidatorResult;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Component;

@Component
public class JwtBlacklistValidator implements OAuth2TokenValidator<Jwt> {

    private static final Logger log =
            LoggerFactory.getLogger(JwtBlacklistValidator.class);
    private static final String BLACKLIST_PREFIX = "blacklisted-token:";
    private final StringRedisTemplate redisTemplate;

    public JwtBlacklistValidator(StringRedisTemplate redisTemplate) {
        this.redisTemplate = redisTemplate;
    }

    @Override
    public OAuth2TokenValidatorResult validate(Jwt jwt) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            String tokenHash = HexFormat.of().formatHex(
                    digest.digest(
                            jwt.getTokenValue().getBytes(StandardCharsets.UTF_8)
                    )
            );

            Boolean blacklisted = redisTemplate.hasKey(
                    BLACKLIST_PREFIX + tokenHash
            );

            if (Boolean.TRUE.equals(blacklisted)) {
                log.info("JWT validation rejected: token is blacklisted");

                return OAuth2TokenValidatorResult.failure(
                        new OAuth2Error(
                                "invalid_token",
                                "JWT token has been revoked",
                                null
                        )
                );
            }

            return OAuth2TokenValidatorResult.success();

        } catch (Exception exception) {
            log.info("JWT blacklist validation unavailable; rejecting request", exception);
            return OAuth2TokenValidatorResult.failure(
                    new OAuth2Error(
                            "server_error",
                            "Token validation service unavailable",
                            null
                    )
            );
        }
    }
}