import Image from "next/image";
import Link from "next/link";

export default function Home() {
  return (
    <main className="min-h-dvh flex flex-col items-center justify-center gap-6 p-6">
      <Image src="/icon.svg" alt="" width={72} height={72} unoptimized />
      <h1 className="text-4xl font-bold">Hectara</h1>
      <p className="text-center">Medidor de distâncias geográficas para o Brasil</p>
      <nav className="flex flex-wrap justify-center gap-3">
        <Link href="/pt-br/" className="rounded-lg bg-primary text-primary-foreground hover:bg-foreground border-b-4 border-route px-6 py-3">Português</Link>
        <Link href="/en/" className="rounded-lg bg-muted hover:bg-secondary px-6 py-3">English</Link>
        <Link href="/es/" className="rounded-lg bg-muted hover:bg-secondary px-6 py-3">Español</Link>
      </nav>
    </main>
  );
}
