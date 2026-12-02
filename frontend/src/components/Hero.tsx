// What the site is and how it works, above the first page of the quote form.
const HOW_IT_WORKS = [
  "Tell us what you are shipping",
  "Compare quotes",
  "Book and print your documents",
];

export default function Hero() {
  return (
    <section className="hero" aria-label="How it works">
      <p className="hero-title">Freight quotes in minutes</p>
      <p className="hero-sub">Compare carriers by price and delivery date, then book online.</p>
      <ol className="hero-steps">
        {HOW_IT_WORKS.map((text) => (
          <li key={text}>{text}</li>
        ))}
      </ol>
    </section>
  );
}
