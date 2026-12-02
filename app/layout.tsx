import type { Metadata } from 'next';
import './globals.css';
import './workspace.css';
export const metadata:Metadata={title:'POS Central | Learning Hub',description:'Your place to learn, practice, and build confidence at POS Central.',robots:{index:false,follow:false}};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="en"><body>{children}</body></html>;}
