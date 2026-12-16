package com.dailynote.authentication.auth.config;

import java.security.interfaces.RSAPrivateKey;
import java.security.interfaces.RSAPublicKey;

import java.util.Base64;

import com.nimbusds.jose.JOSEException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;

import com.nimbusds.jose.jwk.JWKSet;
import com.nimbusds.jose.jwk.RSAKey;
import com.nimbusds.jose.jwk.source.ImmutableJWKSet;
import com.nimbusds.jose.proc.SecurityContext;

@Configuration
public class JwtConfig {

    private static final Logger log =
            LoggerFactory.getLogger(JwtConfig.class);

    @Value("${JWT_PRIVATE_KEY}")
    private String privateKey;

    @Value("${JWT_PUBLIC_KEY}")
    private String publicKey;

    @Bean
    public RSAKey rsaKey() throws Exception {
        log.info("Initializing RSA JWT key configuration");
        String cleanedPrivateKey = privateKey
                .replace("\\n", "\n")
                .replace("-----BEGIN PRIVATE KEY-----", "")
                .replace("-----END PRIVATE KEY-----", "")
                .replaceAll("\\s", "");

        String cleanedPublicKey = publicKey
                .replace("\\n", "\n")
                .replace("-----BEGIN PUBLIC KEY-----", "")
                .replace("-----END PUBLIC KEY-----", "")
                .replaceAll("\\s", "");

        byte[] privateBytes =
                Base64.getDecoder().decode(cleanedPrivateKey);

        byte[] publicBytes =
                Base64.getDecoder().decode(cleanedPublicKey);

        java.security.KeyFactory keyFactory =
                java.security.KeyFactory.getInstance("RSA");

        java.security.spec.PKCS8EncodedKeySpec privateSpec =
                new java.security.spec.PKCS8EncodedKeySpec(privateBytes);

        java.security.spec.X509EncodedKeySpec publicSpec =
                new java.security.spec.X509EncodedKeySpec(publicBytes);

        RSAPrivateKey rsaPrivateKey =
                (RSAPrivateKey) keyFactory.generatePrivate(privateSpec);

        RSAPublicKey rsaPublicKey =
                (RSAPublicKey) keyFactory.generatePublic(publicSpec);

        if (!rsaPrivateKey.getModulus()
                .equals(rsaPublicKey.getModulus())) {

            throw new IllegalStateException(
                    "JWT private and public keys do not belong to the same RSA key pair"
            );
        }

        RSAKey rsaKey = new RSAKey.Builder(rsaPublicKey)
                .privateKey(rsaPrivateKey)
                .keyID("daily-note-auth-key")
                .build();

        log.info("JWT RSA key pair validation successful");

        return rsaKey;
    }

    @Bean
    public JwtEncoder jwtEncoder(RSAKey rsaKey) {
        log.info("Initializing JWT encoder");
        ImmutableJWKSet<SecurityContext> jwkSource =
                new ImmutableJWKSet<>(
                        new JWKSet(rsaKey)
                );
        return new NimbusJwtEncoder(jwkSource);
    }

    @Bean
    public JwtDecoder jwtDecoder(RSAKey rsaKey) throws JOSEException {
        log.info("Initializing JWT decoder");
        return NimbusJwtDecoder
                .withPublicKey(rsaKey.toRSAPublicKey())
                .build();
    }
}
