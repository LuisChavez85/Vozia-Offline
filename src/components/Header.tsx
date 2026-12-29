import { Menu, X } from 'lucide-react';
import { useState } from 'react';
import type { AppView } from '../types';

interface HeaderProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  onOpenUpload: () => void;
}

const NAV_ITEMS: { id: AppView; label: string }[] = [
  { id: 'home', label: 'Inicio' },
  { id: 'library', label: 'Biblioteca' },
  { id: 'series', label: 'Series' },
  { id: 'reader', label: 'Lectura' },
  { id: 'wishlist', label: 'Lista' },
];

export function Header({ activeView, onNavigate, onOpenUpload }: HeaderProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleNav = (view: AppView) => {
    onNavigate(view);
    setMobileOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-[#E4DDD2] dark:border-[#2F2B26] bg-[#FAF8F4]/95 dark:bg-[#141311]/95 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between gap-8 px-5 sm:px-8">
        {/* Zone 1: Single text element wordmark */}
        <button
          type="button"
          onClick={() => handleNav('home')}
          className="font-display text-[28px] font-semibold tracking-tight leading-none text-[#1C1917] dark:text-[#F1EDE5] whitespace-nowrap shrink-0 focus-visible:outline-offset-4"
        >
          Vozia Offline
        </button>

        {/* Zone 2: 5 clean single-line text nav links */}
        <nav
          aria-label="Navegación principal"
          className="hidden md:flex items-center gap-7"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`relative py-1 text-sm font-medium whitespace-nowrap shrink-0 transition-colors duration-150 ${
                  isActive
                    ? 'text-[#1B4332] dark:text-[#C8A878]'
                    : 'text-[#665F57] dark:text-[#9E978C] hover:text-[#1C1917] dark:hover:text-[#F1EDE5]'
                }`}
                aria-current={isActive ? 'page' : undefined}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-[19px] h-[1.5px] bg-[#1B4332] dark:bg-[#C8A878]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary action + mobile menu button */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onOpenUpload}
            className="px-4 py-2 text-xs sm:text-sm font-medium bg-[#1B4332] text-[#FAF8F4] dark:bg-[#C8A878] dark:text-[#141311] hover:bg-[#143326] dark:hover:bg-[#d6b889] transition-colors duration-150 whitespace-nowrap shrink-0"
          >
            Subir libro
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="md:hidden inline-flex h-10 w-10 items-center justify-center text-[#1C1917] dark:text-[#F1EDE5] hover:bg-[#F3EFE8] dark:hover:bg-[#1E1C19] transition-colors"
            aria-label={mobileOpen ? 'Cerrar menú' : 'Abrir menú'}
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <nav
          aria-label="Navegación móvil"
          className="md:hidden border-t border-[#E4DDD2] dark:border-[#2F2B26] bg-[#FAF8F4] dark:bg-[#141311] px-5 py-3 flex flex-col gap-1"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`w-full text-left py-2.5 text-sm font-medium border-b border-[#E4DDD2]/60 dark:border-[#2F2B26]/60 last:border-b-0 ${
                  isActive
                    ? 'text-[#1B4332] dark:text-[#C8A878]'
                    : 'text-[#665F57] dark:text-[#9E978C]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      )}
    </header>
  );
}
