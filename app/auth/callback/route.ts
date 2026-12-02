import { NextResponse } from 'next/server';
// OAuth is no longer used; no authorization code is exchanged here.
export function GET(){return NextResponse.redirect(new URL('/',process.env.APP_URL||'http://localhost:3000'));}
