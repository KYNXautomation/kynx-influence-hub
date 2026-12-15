import { aboutCopy, principles } from "../lib/brandSite";
import { departments, leadership } from "../lib/team";

function People({ people, large = false }) {
  return (
    <ul className={large ? "team-people large" : "team-people"}>
      {people.map((person) => (
        <li key={`${person.name}-${person.title}`}>
          <strong>{person.name}</strong>
          <small>{person.title}</small>
        </li>
      ))}
    </ul>
  );
}

// The About part of the home page. Laid out like cornerstoneent.ph/about: a short "About us" on light.
export function AboutSection() {
  const groups = departments.filter((group) => group.people.length);
  return (
    <div className="home-part" id="about">
      <section className="landing about-intro">
        <h2>About us</h2>
        <p className="lede">{aboutCopy}</p>
      </section>
      <section className="about-band">
        <div className="about-band-inner">
          {leadership.length ? <People people={leadership} large /> : null}
          {groups.map((group) => (
            <section key={group.name} className="about-group">
              <h3>{group.name}</h3>
              <People people={group.people} />
            </section>
          ))}
          <section className="about-group">
            <h3>How we work</h3>
            <ul className="about-values">
              {principles.map((item) => (
                <li key={item.title}>
                  <strong>{item.title}</strong>
                  <p>{item.body}</p>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </section>
    </div>
  );
}
