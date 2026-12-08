import SimplePage from "@/components/SimplePage";
import VerifyEmail from "@/components/VerifyEmail";

export default async function VerifyEmailPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  return (
    <SimplePage title="Confirm your e-mail">
      <VerifyEmail token={typeof token === "string" ? token : ""} />
    </SimplePage>
  );
}
