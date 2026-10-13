import logo from '../assets/sloan-logo.png';

// The Open-Meteo credit is required by its free licence (CC BY 4.0); keep it on every screen.
export default function SiteFooter() {
  return (
    <footer className="site-footer">
      <img src={logo} alt="MIT" />
      <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Weather data by Open-Meteo.com</a>
      <span>·</span>
      <span>
        New snowfall:{' '}
        <a href="https://www.nohrsc.noaa.gov/snowfall/" target="_blank" rel="noreferrer">NOAA National Snowfall Analysis</a>
      </span>
      <span>·</span>
      <span>Made by and for MIT Sloan skiers</span>
    </footer>
  );
}
