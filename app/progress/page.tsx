import ProgressView from "@/components/ProgressView";

export default function ProgressPage() {
  return (
    <section className="page">
      <div className="page-head">
        <h1>Your progress</h1>
        <p>Focus sessions are saved on this device.</p>
      </div>
      <ProgressView />
    </section>
  );
}
