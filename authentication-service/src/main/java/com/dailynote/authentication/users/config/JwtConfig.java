package com.dailynote.authentication.users.config;

import com.nimbusds.jose.JOSEException;
import com.nimbusds.jose.jwk.JWKSet;
import com.nimbusds.jose.jwk.RSAKey;
import com.nimbusds.jose.jwk.source.JWKSource;
import com.nimbusds.jose.proc.SecurityContext;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Lazy;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;

import java.security.KeyFactory;
import java.security.interfaces.RSAPrivateKey;
import java.security.interfaces.RSAPublicKey;
import java.security.spec.PKCS8EncodedKeySpec;
import java.security.spec.X509EncodedKeySpec;
import java.util.Base64;

@Lazy(value = false)
@Configuration
public class JwtConfig {

    @Value("${JWT_PRIVATE_KEY}")
    private String privateKey;

    @Value("${JWT_PUBLIC_KEY}")
    private String publicKey;

    @Bean
    public RSAKey rsaKey() throws Exception {


        String privatePem = privateKey.replace("\\n", "\n");
        String publicPem = publicKey.replace("\\n", "\n");

        String privateContent = privatePem
                .replace("-----BEGIN PRIVATE KEY-----", "")
                .replace("-----END PRIVATE KEY-----", "")
                .replaceAll("\\s", "");

        String publicContent = publicPem
                .replace("-----BEGIN PUBLIC KEY-----", "")
                .replace("-----END PUBLIC KEY-----", "")
                .replaceAll("\\s", "");

        byte[] privateBytes = Base64.getDecoder().decode(privateContent);
        byte[] publicBytes = Base64.getDecoder().decode(publicContent);

        KeyFactory keyFactory = KeyFactory.getInstance("RSA");

        RSAPrivateKey rsaPrivateKey =
                (RSAPrivateKey) keyFactory.generatePrivate(
                        new PKCS8EncodedKeySpec(privateBytes));

        RSAPublicKey rsaPublicKey =
                (RSAPublicKey) keyFactory.generatePublic(
                        new X509EncodedKeySpec(publicBytes));

        if (!rsaPrivateKey.getModulus().equals(rsaPublicKey.getModulus())) {
            throw new IllegalStateException(
                    "JWT private and public keys do not belong to the same RSA key pair"
            );
        }

        return new RSAKey.Builder(rsaPublicKey)
                .privateKey(rsaPrivateKey)
                .keyID("daily-note-rsa-1")
                .build();
    }

    @Bean
    public JwtEncoder jwtEncoder(RSAKey rsaKey) {

        JWKSource<SecurityContext> jwkSource =
                (selector, context) ->
                        selector.select(new JWKSet(rsaKey));

        return new NimbusJwtEncoder(jwkSource);
    }

    @Bean
    public JwtDecoder jwtDecoder(RSAKey rsaKey) throws JOSEException {

        return NimbusJwtDecoder
                .withPublicKey(rsaKey.toRSAPublicKey())
                .build();
    }
}