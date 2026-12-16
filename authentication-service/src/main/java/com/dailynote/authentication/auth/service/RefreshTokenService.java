package com.dailynote.authentication.auth.service;

import com.dailynote.authentication.auth.dto.RefreshTokenResponse;
import com.dailynote.authentication.auth.entity.RefreshTokenEntity;

import com.dailynote.authentication.auth.refresh_tokens.RefreshTokenRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.HexFormat;
import java.util.Optional;

@Service
public class RefreshTokenService {
    private static final Logger log =
            LoggerFactory.getLogger(RefreshTokenService.class);

    private final JwtService jwtService;
    private final JwtDecoder jwtDecoder;
    private final RefreshTokenRepository repository;

    public RefreshTokenService(
            JwtService jwtService,
            JwtDecoder jwtDecoder,
            RefreshTokenRepository repository) {

        this.jwtService = jwtService;
        this.jwtDecoder = jwtDecoder;
        this.repository = repository;
    }

    public RefreshTokenResponse refreshToken(String refreshToken) {
        log.info("Refresh token validation started");
        try {
            Jwt jwt = jwtDecoder.decode(refreshToken);

            String userId = jwt.getSubject();
            String tokenType = jwt.getClaimAsString("token_type");

            if (userId == null || userId.isBlank()
                    || !"refresh".equals(tokenType)) {
                throw new BadCredentialsException("Invalid refresh token");
            }
            log.info("Refresh token hash lookup started");
            String tokenHash = hashToken(refreshToken);
            Optional<RefreshTokenEntity> storedTokenOptional =
                    repository.findByTokenHash(tokenHash);

            log.info("Refresh token hash matched in database: {}",
                    storedTokenOptional.isPresent());

            RefreshTokenEntity storedToken = repository
                    .findByTokenHash(tokenHash)
                    .orElseThrow(() ->
                            new BadCredentialsException(
                                    "Refresh token not found"));

            log.info(
                    "Refresh token DB validation: userIdMatch={}, revoked={}, dbExpiry={}, currentTime={}",
                    userId.equals(storedToken.getUserId()),
                    storedToken.isRevoked(),
                    storedToken.getExpiryDate(),
                    Instant.now()
            );
            if (storedToken.isRevoked()
                    || !storedToken.getExpiryDate().isAfter(Instant.now())
                    || !userId.equals(storedToken.getUserId())) {
                throw new BadCredentialsException(
                        "Refresh token expired or revoked");
            }

            storedToken.setRevoked(true);
            repository.save(storedToken);

            // Generate new token pair
            String newAccessToken =
                    jwtService.generateAccessToken(userId);

            String newRefreshToken =
                    createRefreshToken(userId);

            log.info("Refresh token rotation successful for userId: {}", userId);

            return new RefreshTokenResponse(
                    newAccessToken,
                    newRefreshToken,
                    "Bearer",
                    jwtService.getAccessExpiration() / 1000
            );

        } catch (BadCredentialsException ex) {
            log.info("Refresh token rejected: {}", ex.getMessage());
            throw ex;

        } catch (Exception ex) {
            log.info("Refresh token validation failed: {}", ex.getMessage());
            throw new BadCredentialsException(
                    "Invalid or expired refresh token");
        }
    }

    public String createRefreshToken(String userId) {
        log.info("Creating refresh token for userId: {}", userId);
        String token = jwtService.generateRefreshToken(userId);
        RefreshTokenEntity entity = new RefreshTokenEntity(
                userId,
                hashToken(token),
                Instant.now().plusMillis(
                        jwtService.getRefreshExpiration())
        );

        repository.save(entity);
        log.info("Refresh token saved successfully for userId: {}", userId);
        return token;
    }

    private String hashToken(String token) {
        try {
            MessageDigest digest =
                    MessageDigest.getInstance("SHA-256");

            byte[] hash = digest.digest(
                    token.getBytes(StandardCharsets.UTF_8));

            return HexFormat.of().formatHex(hash);
        } catch (Exception ex) {
            log.info("Refresh token hashing failed: {}", ex.getMessage());
            throw new IllegalStateException("Unable to hash refresh token");
        }
    }
}