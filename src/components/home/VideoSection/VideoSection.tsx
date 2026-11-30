'use client';

import React, { useEffect, useRef, useState } from 'react';
import type { HomeVideoItem } from '@/lib/strapi';
import './VideoSection.css';
import GoldValueForm from '../GoldValueForm/GoldValueForm';

const DEFAULT_LANGUAGES = [
  { code: 'hi', label: 'हिंदी', poster: '/images/home/video_thumb.png', video: '/videos/goldpoint-hindi.mp4' },
  { code: 'ml', label: 'മലയാളം', poster: '/images/home/video_thumb.png', video: '/videos/goldpoint-malayalam.mp4' },
  { code: 'ta', label: 'தமிழ்', poster: '/images/home/video_thumb.png', video: '/videos/goldpoint-tamil.mp4' },
  { code: 'kn', label: 'ಕನ್ನಡ', poster: '/images/home/video_thumb.png', video: '/videos/goldpoint-kannada.mp4' },
  { code: 'te', label: 'తెలుగు', poster: '/images/home/video_thumb.png', video: '/videos/goldpoint-telugu.mp4' },
  // { code: 'en', label: 'EN', poster: '/images/home/video_thumb.png', video: null },
  // { code: 'mr', label: 'मराठी', poster: '/images/home/video_thumb.png', video: null },
  // { code: 'bn', label: 'বাংলা', poster: '/images/home/video_thumb.png', video: null },
];

const VISIBLE_COUNT = 4;

interface VideoSectionProps {
  videos?: HomeVideoItem[];
  showCalculator?: boolean;
}

export default function VideoSection({ videos, showCalculator = false }: VideoSectionProps) {
  const languages = React.useMemo(() => {
    if (videos && videos.length > 0) {
      return videos.map((item) => ({
        code: item.code,
        label: item.label,
        poster: item.poster || '/images/home/video_thumb.png',
        video: item.video || item.videoUrl || null,
      }));
    }
    return DEFAULT_LANGUAGES;
  }, [videos]);

  const [activeCode, setActiveCode] = useState(languages[0]?.code ?? 'hi');
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);

  const visibleLanguages = languages.slice(0, VISIBLE_COUNT);
  const moreLanguages = languages.slice(VISIBLE_COUNT);
  const activeLanguage = languages.find((l) => l.code === activeCode) ?? languages[0];

  const selectLanguage = (code: string) => {
    setActiveCode(code);
    setDropdownOpen(false);
    setIsPlaying(false);
  };

  useEffect(() => {
    videoRef.current?.pause();
  }, [activeCode]);

  const togglePlay = () => {
    const video = videoRef.current;
    if (!video) return;
    // isPlaying follows the video's own play/pause events, so a play() the browser
    // rejects (autoplay policy, load failure) does not leave the UI stuck in "playing".
    if (video.paused) {
      setDropdownOpen(false);
      video.play().catch((err) => {
        console.warn('[VideoSection] Video playback failed:', err);
      });
    } else {
      video.pause();
    }
  };

  return (
    <section className="vs-section">
      <div className="container">
        <div className="vs-grid">
          {/* Left: Video player with language switcher */}
          <div className="vs-video-card">
            {activeLanguage.video ? (
              <video
                key={activeLanguage.code}
                ref={videoRef}
                poster={activeLanguage.poster}
                className="vs-video-el"
                playsInline
                preload="metadata"
                onClick={togglePlay}
                onPlay={() => setIsPlaying(true)}
                onPause={() => setIsPlaying(false)}
                onEnded={() => setIsPlaying(false)}
              >
                <source src={activeLanguage.video} type="video/mp4" />
              </video>
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={activeLanguage.poster}
                alt={`Gold valuation demo video — ${activeLanguage.label}`}
                className="vs-video-poster"
              />
            )}

            <button
              type="button"
              className={`vs-play-btn ${isPlaying ? 'vs-play-btn-playing' : ''}`}
              aria-label={isPlaying ? 'Pause video' : 'Play video'}
              onClick={togglePlay}
              disabled={!activeLanguage.video}
            >
              {isPlaying ? (
                <svg viewBox="0 0 24 24" fill="currentColor">
                  <rect x="6" y="5" width="4" height="14" />
                  <rect x="14" y="5" width="4" height="14" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" fill="currentColor">
                  <path d="M8 5v14l11-7z" />
                </svg>
              )}
            </button>

            <div className={`vs-lang-bar ${isPlaying ? 'vs-lang-bar-hidden' : ''}`} aria-hidden={isPlaying}>
              {visibleLanguages.map((lang) => (
                <button
                  key={lang.code}
                  type="button"
                  className={`vs-lang-btn ${activeCode === lang.code ? 'vs-lang-active' : ''}`}
                  onClick={() => selectLanguage(lang.code)}
                >
                  {lang.label}
                </button>
              ))}

              <span className="vs-lang-divider" />

              <div className="vs-lang-more-wrap">
                <button
                  type="button"
                  className="vs-lang-more-btn"
                  aria-label="Show more languages"
                  aria-expanded={dropdownOpen}
                  onClick={() => setDropdownOpen((prev) => !prev)}
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="6 9 12 15 18 9" />
                  </svg>
                </button>

                {dropdownOpen && (
                  <div className="vs-lang-dropdown">
                    {moreLanguages.map((lang) => (
                      <button
                        key={lang.code}
                        type="button"
                        className={`vs-lang-dropdown-item ${activeCode === lang.code ? 'vs-lang-active' : ''}`}
                        onClick={() => selectLanguage(lang.code)}
                      >
                        {lang.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Right: GoldValueForm Enquiry */}
          <div className="vs-brand-card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
            <GoldValueForm 
              isSideForm={true} 
              heading="Contact us today" 
              headingHighlight="" 
              buttonLabel="Submit Enquiry" 
            />
          </div>
        </div>
      </div>
    </section>
  );
}
