import SimplePage from "@/components/SimplePage";
import ResetPassword from "@/components/ResetPassword";

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  return (
    <SimplePage title="Choose a new password">
      <ResetPassword token={typeof token === "string" ? token : ""} />
    </SimplePage>
  );
}
