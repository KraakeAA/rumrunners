import AuthForm from "@/components/AuthForm";

export default async function Register({
  searchParams
}: {
  searchParams: Promise<{ ref?: string | string[] }>;
}) {
  const sp = await searchParams;
  const raw = Array.isArray(sp.ref) ? sp.ref[0] : sp.ref;
  const refCode = (raw || "").trim().slice(0, 18);
  return <AuthForm mode="register" refCode={refCode} />;
}
