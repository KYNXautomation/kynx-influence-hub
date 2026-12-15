import { brands } from "../lib/brands";
import { basePath } from "../lib/paths";

export function BrandLogos() {
  return (
    <section className="brand-logos" aria-labelledby="brand-logos-title">
      <h2 id="brand-logos-title">Brands we have worked with</h2>
      <ul>
        {brands.map(({ name, logo, width }) => (
          <li key={name}>{logo ? <img src={`${basePath}/brands/${logo}`} alt={name} style={{ width }} /> : <span>{name}</span>}</li>
        ))}
      </ul>
    </section>
  );
}
