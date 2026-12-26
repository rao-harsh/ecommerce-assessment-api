import jwt from 'jsonwebtoken';
import { createHash, randomUUID } from 'node:crypto';
import type { Request, RequestHandler } from 'express';
import { Store } from './db.js';
import { fail, required } from './types.js';
type Token = {sub:string;sid:string;kind:'access'|'refresh';jti:string;exp:number};
export type AuthRequest = Request & {userId?:number;sessionId?:string};
const hash = (s:string) => createHash('sha256').update(s).digest('hex');
const seconds = (v:string|undefined,fallback:number) => {const n=Number(v??fallback); if (!Number.isInteger(n)||n<1||n>31536000) throw new Error('Invalid token TTL'); return n;};
export function authService(store:Store) {
  const accessSecret=process.env.ACCESS_TOKEN_SECRET||store.secret('access_secret');
  const refreshSecret=process.env.REFRESH_TOKEN_SECRET||store.secret('refresh_secret');
  if(accessSecret.length<32||refreshSecret.length<32||accessSecret===refreshSecret) throw new Error('Token secrets must be distinct and at least 32 characters.');
  const at=seconds(process.env.ACCESS_TOKEN_TTL_SECONDS,900), rt=seconds(process.env.REFRESH_TOKEN_TTL_SECONDS,604800);
  const issuer='assessment-shop';
  function sign(userId:number,sid:string,kind:'access'|'refresh') {
    return jwt.sign({sid,kind},kind==='access'?accessSecret:refreshSecret,{algorithm:'HS256',issuer,audience:kind,subject:String(userId),jwtid:randomUUID(),expiresIn:kind==='access'?at:rt});
  }
  function verify(token:string,kind:'access'|'refresh'):Token {
    try {
      const payload=jwt.verify(token,kind==='access'?accessSecret:refreshSecret,{algorithms:['HS256'],issuer,audience:kind}) as Token;
      if(payload.kind!==kind||!payload.sid||!Number.isSafeInteger(Number(payload.sub))||Number(payload.sub)<1) throw new Error('Invalid claims');
      return payload;
    } catch {return fail(401,'INVALID_TOKEN','Token is invalid or expired.');}
  }
  function issue(userId:number,sid:string=randomUUID()) {
    const accessToken=sign(userId,sid,'access'), refreshToken=sign(userId,sid,'refresh');
    store.run('INSERT INTO sessions(id,user_id,refresh_hash,expires_at) VALUES (?,?,?,?) ON CONFLICT(id) DO UPDATE SET refresh_hash=excluded.refresh_hash, expires_at=excluded.expires_at',sid,userId,hash(refreshToken),Date.now()+rt*1000);
    return {accessToken,refreshToken,tokenType:'Bearer',expiresIn:at,refreshExpiresIn:rt};
  }
  function refresh(token:string) {
    const p=verify(token,'refresh'), uid=Number(p.sub);
    return store.transaction(()=>{
      const s=required(store.get<{refresh_hash:string;expires_at:number}>('SELECT refresh_hash,expires_at FROM sessions WHERE id=? AND user_id=?',p.sid,uid),401,'INVALID_TOKEN','Session has ended.');
      if(s.expires_at<=Date.now()||s.refresh_hash!==hash(token)) return fail(401,'INVALID_TOKEN','Refresh token is invalid or expired.');
      return issue(uid,p.sid);
    });
  }
  const requireAuth:RequestHandler=(req,_res,next)=>{
    try {
      const token=req.headers.authorization?.match(/^Bearer\s+(\S+)$/i)?.[1];
      if(!token) return fail(401,'AUTH_REQUIRED','A Bearer access token is required.');
      const p=verify(token,'access'), uid=Number(p.sub);
      required(store.get('SELECT id FROM sessions WHERE id=? AND user_id=? AND expires_at>?',p.sid,uid,Date.now()),401,'INVALID_TOKEN','Session has ended.');
      (req as AuthRequest).userId=uid;(req as AuthRequest).sessionId=p.sid;next();
    }catch(error){next(error);}
  };
  return {issue,refresh,requireAuth};
}
export function userId(req:Request):number {return (req as AuthRequest).userId!;}
