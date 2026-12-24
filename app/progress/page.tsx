import ProgressView from "@/components/ProgressView";

export default function ProgressPage() {
  return (
    <section className="page">
      <div className="page-head">
        <h1>Your progress</h1>
        <p>Completed focus sessions and your recent rhythm.</p>
      </div>
      <ProgressView />
    </section>
  );
}
