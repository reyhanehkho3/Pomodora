import AuthForm from "@/components/AuthForm";

export default function LoginPage() {
  return (
    <section className="page">
      <div className="page-head">
        <h1>Account</h1>
        <p>Sign in to keep your focus progress across devices.</p>
      </div>
      <AuthForm />
    </section>
  );
}
