package com.dailynote.authentication.users.repo;

import com.dailynote.authentication.users.entity.Users;
import org.springframework.data.mongodb.repository.MongoRepository;

import java.util.Optional;

public interface UserRepository extends MongoRepository<Users, String> {

    Optional<Users> findByEmail(String email);

    boolean existsByEmailIgnoreCase(String email);

    Optional<Users> findByEmailVerificationToken(String token);
}
