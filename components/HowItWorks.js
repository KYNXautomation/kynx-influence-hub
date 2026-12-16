import Link from "next/link";
import { HeroGlow } from "./HeroGlow";
import { StepGrid } from "./PublicFooter";

const steps = [
  ["Share your goal", "Tell us what you want to grow: sales, sign-ups, installs, or awareness for a launch."],
  ["We pick the creators", "We shortlist creators from nano to mega tier, agree the terms, and brief them."],
  ["Track every post", "Approve drafts, watch posts go live, and see the views each one delivered."],
];

// The top of the home page: the headline and the three campaign steps.
export function HowItWorks() {
  return (
    <>
      <section className="intro-band">
        <HeroGlow />
        <div>
          <h2>Find the right creators.<br />Agree on the plan.<br /><em>Grow with every post.</em></h2>
          <p className="lede">We match your brand with creators from nano to mega tier, run the campaign end to end, and show you what each post delivered.</p>
        </div>
        <div className="intro-action">
          <Link className="join" href="/#contact">Work with us →</Link>
          <small>Tell us about your brand and we will put a campaign plan together.</small>
        </div>
      </section>
      <StepGrid steps={steps} />
    </>
  );
}
