import LandingNav from '../components/LandingNav';
import LandingHero from '../components/LandingHero';
import HeroMockup from '../components/HeroMockup';
import Testimonial from '../components/Testimonial';
import CodeSearchFeature from '../components/CodeSearchFeature';
import ClosingCta from '../components/ClosingCta';
import LandingFooter from '../components/LandingFooter';
import AuroraBackground from '../components/AuroraBackground';
import ScrollProgress from '../components/ScrollProgress';
import Reveal from '../components/Reveal';

export default function LandingPage() {
  return (
    <div className="relative min-h-screen bg-bg-deep text-text overflow-hidden">
      <ScrollProgress />
      <AuroraBackground />
      <div className="relative z-10">
        <LandingNav />
        <LandingHero />
        <Reveal><HeroMockup /></Reveal>
        <Reveal delay={0.05}><Testimonial /></Reveal>
        <Reveal delay={0.05}><CodeSearchFeature /></Reveal>
        <Reveal delay={0.05}><ClosingCta /></Reveal>
        <Reveal delay={0.05}><LandingFooter /></Reveal>
      </div>
    </div>
  );
}
