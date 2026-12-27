import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CalendarClock,
  CarFront,
  CheckCircle2,
  Gauge,
  Heart,
  MapPin,
  ShieldCheck,
  Sparkles,
  Star,
  Wallet,
} from 'lucide-react';
import { getDashboardPath, useAuth } from '../context/AuthContext';

const TRUST_PILLARS = [
  {
    icon: ShieldCheck,
    title: 'Admin-Verified Drivers',
    text: 'Every personal driver is background-checked, licence-verified, and approved before accepting a single journey.',
  },
  {
    icon: Gauge,
    title: 'Vehicle Care & Odometer Logs',
    text: 'Starting and ending odometer readings plus optional vehicle photos protect your car from pickup to drop-off.',
  },
  {
    icon: Wallet,
    title: 'Honest Hourly Pricing',
    text: 'Upfront fare estimates with server-calculated invoices and dual-confirmed UPI or Cash payments.',
  },
];

const HOW_IT_WORKS = [
  {
    step: '01',
    icon: MapPin,
    title: 'Pin Pickup & Destination',
    text: 'Use live GPS or search any address on the interactive map to view your route and travel time.',
  },
  {
    step: '02',
    icon: CarFront,
    title: 'Add Your Own Vehicle',
    text: 'Select a saved car or add make, model, plate, and transmission so your driver arrives prepared.',
  },
  {
    step: '03',
    icon: CalendarClock,
    title: 'Book Now or Schedule',
    text: 'Request an immediate driver or reserve ahead — even prioritize your favourite trusted drivers.',
  },
  {
    step: '04',
    icon: Star,
    title: 'Safe Ride & Clear Invoice',
    text: 'Follow live trip updates, verify final fare and payment, and rate your experience both ways.',
  },
];

const WHY_BURAQQ = [
  {
    icon: ShieldCheck,
    title: 'Safety First',
    text: 'Private driver contact details stay protected until acceptance, and emergency SOS details are one tap away.',
  },
  {
    icon: Heart,
    title: 'Favourite Drivers',
    text: 'Save drivers you trust and request them again whenever they are available for your next drive.',
  },
  {
    icon: Sparkles,
    title: 'Stress-Free Travel',
    text: 'Sit back in the comfort of your own car during city errands, airport runs, late nights, or family events.',
  },
];

export default function Home() {
  const { isAuthenticated, user } = useAuth();
  const pageRef = useRef(null);
  const progressRef = useRef(null);
  const parallaxRef = useRef(null);

  // Smooth scroll progress bar & subtle background parallax
  useEffect(() => {
    let ticking = false;
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(() => {
        const scrollTop = window.scrollY || 0;
        const docHeight =
          document.documentElement.scrollHeight - window.innerHeight;
        const pct = docHeight > 0 ? Math.min(1, Math.max(0, scrollTop / docHeight)) : 0;
        if (progressRef.current) {
          progressRef.current.style.transform = `scaleX(${pct})`;
        }
        if (parallaxRef.current) {
          parallaxRef.current.style.transform = `translate3d(0, ${Math.min(scrollTop * 0.16, 90)}px, 0)`;
        }
        ticking = false;
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Scroll-triggered reveal animations
  useEffect(() => {
    const root = pageRef.current;
    if (!root) return undefined;
    const nodes = root.querySelectorAll('.reveal-on-scroll');

    if (!('IntersectionObserver' in window)) {
      nodes.forEach((n) => n.classList.add('is-visible'));
      return undefined;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.14, rootMargin: '0px 0px -30px 0px' }
    );

    nodes.forEach((n) => observer.observe(n));
    return () => observer.disconnect();
  }, []);

  return (
    <div className="about-page" ref={pageRef}>
      {/* Live crimson scroll-progress line */}
      <div className="scroll-progress-bar" ref={progressRef} aria-hidden="true" />

      {/* Hero Section with Live Animated Night-Drive Background */}
      <section className="about-hero">
        <div className="about-hero-bg" ref={parallaxRef} aria-hidden="true">
          <div className="about-orb about-orb-red" />
          <div className="about-orb about-orb-slate" />
          <div className="about-road-grid" />
          <div className="about-light-streak streak-1" />
          <div className="about-light-streak streak-2" />
          <div className="about-light-streak streak-3" />
        </div>

        <div className="container hero-grid about-hero-content">
          <div className="reveal-on-scroll is-visible">
            <span className="eyebrow">
              <span className="live-dot" aria-hidden="true" />
              Buraqq Drive · Personal Chauffeur Service
            </span>
            <h1 className="hero-title about-hero-title">
              Your Car. <br />
              <span className="brand-accent">Our Responsibility.</span>
            </h1>
            <p className="hero-text">
              Enjoy the comfort of travelling in your own vehicle with a verified, professional
              driver behind the wheel. From airport drops and business meetings to relaxed family
              journeys, Buraqq Drive handles every mile with care and precision.
            </p>
            <div className="hero-cta">
              {isAuthenticated ? (
                <>
                  <Link to={getDashboardPath(user.role)} className="btn btn-primary btn-lg">
                    Go to Dashboard
                    <ArrowRight size={18} />
                  </Link>
                  {user.role === 'customer' && (
                    <Link to="/book" className="btn btn-secondary btn-lg">
                      Book a Driver
                    </Link>
                  )}
                </>
              ) : (
                <>
                  <Link to="/register" className="btn btn-primary btn-lg">
                    Book Your Driver
                    <ArrowRight size={18} />
                  </Link>
                  <Link to="/login" className="btn btn-secondary btn-lg">
                    Sign In
                  </Link>
                </>
              )}
            </div>
          </div>

          <div className="hero-panel about-trust-panel">
            {TRUST_PILLARS.map((item, idx) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="hero-panel-item reveal-on-scroll is-visible"
                  style={{ transitionDelay: `${idx * 90}ms` }}
                >
                  <div className="icon-box about-icon-accent">
                    <Icon size={20} />
                  </div>
                  <div>
                    <h3>{item.title}</h3>
                    <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem' }}>
                      {item.text}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* How It Works — Animated on Scroll */}
      <section className="about-section">
        <div className="container">
          <div className="section-heading reveal-on-scroll">
            <h2>How Buraqq Drive Works</h2>
            <p>A seamless four-step experience designed around your car and your schedule.</p>
          </div>
          <div className="about-steps-grid">
            {HOW_IT_WORKS.map((item, idx) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.step}
                  className="about-step-card reveal-on-scroll"
                  style={{ transitionDelay: `${idx * 85}ms` }}
                >
                  <div className="about-step-top">
                    <div className="icon-box about-icon-accent">
                      <Icon size={19} />
                    </div>
                    <span className="about-step-num">{item.step}</span>
                  </div>
                  <h3>{item.title}</h3>
                  <p>{item.text}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Promise / Why Choose Us */}
      <section className="about-section about-section-alt">
        <div className="container">
          <div className="section-heading reveal-on-scroll">
            <h2>Driven by Trust, Built Around You</h2>
            <p>
              Whether it is a busy weekday commute or an important family occasion, we treat your
              car like our own.
            </p>
          </div>
          <div className="features-grid">
            {WHY_BURAQQ.map((item, idx) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="feature-card about-feature-card reveal-on-scroll"
                  style={{ transitionDelay: `${idx * 90}ms` }}
                >
                  <div className="icon-box about-icon-accent">
                    <Icon size={20} />
                  </div>
                  <h3>{item.title}</h3>
                  <p>{item.text}</p>
                </div>
              );
            })}
          </div>

          <div className="about-promise-banner reveal-on-scroll">
            <div>
              <h2>Ready to sit back and enjoy the ride?</h2>
              <p>Your car stays yours. Getting you there safely is our responsibility.</p>
            </div>
            <div className="about-promise-actions">
              <div className="about-promise-check">
                <CheckCircle2 size={16} /> Verified Drivers
              </div>
              <Link
                to={isAuthenticated ? (user.role === 'customer' ? '/book' : getDashboardPath(user.role)) : '/register'}
                className="btn btn-primary btn-lg"
              >
                {isAuthenticated && user.role === 'customer' ? 'Book a Driver' : isAuthenticated ? 'Open Dashboard' : 'Get Started'}
                <ArrowRight size={18} />
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
