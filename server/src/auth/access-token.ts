import { jwtVerify, SignJWT } from 'jose';

const ALGORITHM = 'HS256';

export function createAccessTokens(secret: string) {
  const key = new TextEncoder().encode(secret);

  return {
    sign(userId: string) {
      return new SignJWT()
        .setProtectedHeader({ alg: ALGORITHM })
        .setSubject(userId)
        .setIssuedAt()
        .setExpirationTime('15m')
        .sign(key);
    },

    /** Devuelve el id del usuario, o `null` si el token no es válido o venció. */
    async verify(token: string) {
      try {
        const { payload } = await jwtVerify(token, key, {
          algorithms: [ALGORITHM],
          requiredClaims: ['sub', 'exp'],
        });
        return payload.sub ?? null;
      } catch {
        return null;
      }
    },
  };
}

export type AccessTokens = ReturnType<typeof createAccessTokens>;
