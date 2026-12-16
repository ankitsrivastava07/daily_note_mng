package com.dailynote.authentication.auth.refresh_tokens;

import java.util.Optional;

import com.dailynote.authentication.auth.entity.RefreshTokenEntity;
import org.springframework.data.mongodb.repository.MongoRepository;

public interface RefreshTokenRepository
        extends MongoRepository<RefreshTokenEntity, String> {
    Optional<RefreshTokenEntity> findByTokenHash(String tokenHash);
}