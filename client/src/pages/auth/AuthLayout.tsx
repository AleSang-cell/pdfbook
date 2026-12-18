import type { ReactNode } from "react";
import { Link } from "react-router";
import styles from "./AuthLayout.module.css";

type AuthLayoutProps = {
  title: string;
  children: ReactNode;
  footer: ReactNode;
};

export function AuthLayout({ title, children, footer }: AuthLayoutProps) {
  return (
    <div className={styles.page}>
      <title>{`${title} · PDFBOOK!`}</title>
      <Link to="/" className={styles.brand}>
        PDFBOOK!
      </Link>
      <main className={styles.card}>
        <h1 className={styles.title}>{title}</h1>
        {children}
      </main>
      <p className={styles.footer}>{footer}</p>
    </div>
  );
}
