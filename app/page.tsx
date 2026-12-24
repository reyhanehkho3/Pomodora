import Timer from "@/components/Timer";

export default function HomePage() {
  return (
    <section className="page">
      <div className="page-head">
        <h1>Focus</h1>
        <p>Work for 25 minutes. Then take a short break.</p>
      </div>
      <Timer />
    </section>
  );
}
