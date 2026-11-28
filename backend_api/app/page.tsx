import Link from 'next/link';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { PRODUCTS } from '@/lib/constants';

export default function LandingPage() {
  return (
    <main className="min-h-screen bg-gradient-to-b from-slate-50 to-white">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-6">
        <p className="text-xl font-bold text-brand-600">Socializ</p>
        <Link href="/login" className={cn(buttonVariants({ variant: 'outline', size: 'sm' }))}>
          Sign in
        </Link>
      </header>

      <section className="mx-auto max-w-4xl px-6 pb-16 pt-12 text-center">
        <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">
          One identity. <span className="text-brand-600">Every community.</span>
        </h1>
        <p className="mx-auto mt-5 max-w-2xl text-lg text-slate-600">
          Socializ connects KIIT Hub, TECH 30, and Socializ Games under a single membership:
          one card, one profile, one place to track everything you build.
        </p>
        <div className="mt-8 flex justify-center gap-3">
          <Link href="/login" className={cn(buttonVariants({ size: 'lg' }))}>
            Join Socializ
          </Link>
          <Link
            href="#products"
            className={cn(buttonVariants({ variant: 'outline', size: 'lg' }))}
          >
            Explore
          </Link>
        </div>
      </section>

      <section id="products" className="mx-auto max-w-6xl px-6 pb-24">
        <div className="grid gap-6 md:grid-cols-3">
          {PRODUCTS.map((p) => (
            <Card key={p.id}>
              <CardHeader>
                <CardTitle>{p.name}</CardTitle>
                <CardDescription>{p.description}</CardDescription>
              </CardHeader>
              <CardContent>
                <a
                  href={p.url}
                  className={cn(buttonVariants({ variant: 'outline', size: 'sm' }))}
                >
                  Learn more
                </a>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      <footer className="border-t bg-white">
        <div className="mx-auto max-w-6xl px-6 py-6 text-sm text-slate-500">
          © {new Date().getFullYear()} Socializ
        </div>
      </footer>
    </main>
  );
}
