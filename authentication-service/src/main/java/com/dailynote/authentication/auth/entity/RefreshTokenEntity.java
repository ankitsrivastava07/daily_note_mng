
package com.dailynote.authentication.auth.entity;

import java.time.Instant;

import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.mapping.Document;

@Document(collection = "refresh_tokens")
public class RefreshTokenEntity {

    @Id
    private String id;

    private String userId;
    private String tokenHash;
    private Instant expiryDate;
    private boolean revoked;

    public RefreshTokenEntity() {
    }

    public RefreshTokenEntity(
            String userId,
            String tokenHash,
            Instant expiryDate) {

        this.userId = userId;
        this.tokenHash = tokenHash;
        this.expiryDate = expiryDate;
        this.revoked = false;
    }

    public String getId() {
        return id;
    }

    public void setId(String id) {
        this.id = id;
    }

    public String getUserId() {
        return userId;
    }

    public void setUserId(String userId) {
        this.userId = userId;
    }

    public String getTokenHash() {
        return tokenHash;
    }

    public void setTokenHash(String tokenHash) {
        this.tokenHash = tokenHash;
    }

    public Instant getExpiryDate() {
        return expiryDate;
    }

    public void setExpiryDate(Instant expiryDate) {
        this.expiryDate = expiryDate;
    }

    public boolean isRevoked() {
        return revoked;
    }

    public void setRevoked(boolean revoked) {
        this.revoked = revoked;
    }
}
