import { NextResponse } from 'next/server';
// Retired login URL: old bookmarks return to password sign-in.
export function GET(){return NextResponse.redirect(new URL('/',process.env.APP_URL||'http://localhost:3000'));}
