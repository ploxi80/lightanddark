import React from 'react';
import { useArchonStore } from '../../game/store';

export const PrivacyModal: React.FC = () => {
  const privacyOpen = useArchonStore((s) => s.privacyOpen);
  const setPrivacyOpen = useArchonStore((s) => s.setPrivacyOpen);

  if (!privacyOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Datenschutzerklärung"
      onClick={() => setPrivacyOpen(false)}
      className="pointer-events-auto fixed inset-0 z-[80] flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="panel-glass w-full max-w-2xl max-h-[85vh] rounded-3xl p-6 flex flex-col border-amber-400/40 shadow-2xl"
      >
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-amber-200">
              Datenschutzerklärung
            </h2>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Light and Dark — Rein privates, nicht-kommerzielles Projekt (Hosting über GitHub Pages)
            </p>
          </div>
          <button
            type="button"
            onClick={() => setPrivacyOpen(false)}
            className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-slate-200 transition"
          >
            Schließen
          </button>
        </div>

        <div className="overflow-y-auto custom-scroll pr-2 text-xs sm:text-sm text-slate-300 space-y-3.5 leading-relaxed flex-1">
          <section className="p-3.5 rounded-xl bg-white/5 border border-white/10">
            <h3 className="font-display font-bold text-amber-200 mb-1">
              1. Privates Projekt (kein kommerzielles Angebot)
            </h3>
            <p>
              Diese Webanwendung („Light and Dark“) ist ein rein privates, nicht-kommerzielles
              Freizeit- und Hobbyprojekt ohne gewerbliche Zwecke, ohne Werbung, ohne
              Nutzerkonten und ohne Verkauf von Waren oder Dienstleistungen.
            </p>
          </section>

          <section className="p-3.5 rounded-xl bg-white/5 border border-white/10">
            <h3 className="font-display font-bold text-amber-200 mb-1">
              2. Hosting über GitHub Pages &amp; Server-Logfiles
            </h3>
            <p>
              Diese Seite wird als statische Webanwendung über <strong>GitHub Pages</strong>{' '}
              bereitgestellt. Anbieter ist die GitHub, Inc., 88 Colin P Kelly Jr St, San Francisco,
              CA 94107, USA (für den EWR vertreten durch GitHub B.V., Prins Bernhardplein 200,
              1097 JB Amsterdam, Niederlande).
            </p>
            <p className="mt-2">
              Beim Aufruf der Seite erfasst GitHub technisch bedingt Verbindungsdaten in
              Server-Logfiles (insbesondere IP-Adresse, Datum und Uhrzeit des Zugriffs, abgerufene
              Datei/URL, Browsertyp, Betriebssystem und Referrer-URL), um die Website sicher und
              zuverlässig auszuliefern (Art. 6 Abs. 1 lit. f DSGVO). Der Betreiber dieses privaten
              Projekts erhält selbst keinen direkten Zugriff auf personenbezogene Server-Logs von
              GitHub.
            </p>
            <p className="mt-2">
              GitHub verarbeitet Daten ggf. auch in den USA auf Grundlage geeigneter Garantien
              (EU-US Data Privacy Framework / Standardvertragsklauseln). Weitere Informationen
              findest du in der{' '}
              <a
                href="https://docs.github.com/de/site-policy/privacy-policies/github-general-privacy-statement"
                target="_blank"
                rel="noopener noreferrer"
                className="text-amber-300 underline hover:text-amber-200"
              >
                Datenschutzerklärung von GitHub
              </a>
              .
            </p>
          </section>

          <section className="p-3.5 rounded-xl bg-white/5 border border-white/10">
            <h3 className="font-display font-bold text-amber-200 mb-1">
              3. Keine Cookies, kein Tracking, keine externen Dienste
            </h3>
            <p>
              Diese Anwendung setzt <strong>keine Tracking- oder Marketing-Cookies</strong> ein,
              verwendet <strong>keine Analyse-Tools</strong> (wie z. B. Google Analytics) und lädt{' '}
              <strong>keine externen Schriftarten, CDNs oder Drittanbieter-Skripte</strong>.
            </p>
          </section>

          <section className="p-3.5 rounded-xl bg-white/5 border border-white/10">
            <h3 className="font-display font-bold text-amber-200 mb-1">
              4. Lokale Speicherung im Browser (localStorage)
            </h3>
            <p>
              Zur Verbesserung der Bedienbarkeit speichert die Anwendung ausschließlich technische
              Komfort-Einstellungen lokal im <code>localStorage</code> deines Browsers:
            </p>
            <ul className="list-disc pl-5 mt-1.5 space-y-1">
              <li>Gamepad-Zeiger-Einstellungen (Deadzone &amp; Empfindlichkeit)</li>
              <li>Audio-Einstellungen (Musik- und Sound-Lautstärke)</li>
              <li>Darstellungs- &amp; Arena-Optionen (3D/2D-Modus, Sudden Death &amp; Zielmodus)</li>
            </ul>
            <p className="mt-1.5">
              Diese Werte verlassen dein Endgerät nicht, werden nicht an Dritte übertragen und
              können jederzeit über die Browser-Einstellungen gelöscht werden. Bei Nutzung bzw.
              Installation als Web-App (PWA) werden zudem die statischen Spieldateien rein lokal
              im Browser-Cache gespeichert.
            </p>
          </section>

          <section className="p-3.5 rounded-xl bg-white/5 border border-white/10">
            <h3 className="font-display font-bold text-amber-200 mb-1">
              5. Lokale Passwortprüfung, Gamepad &amp; Audio
            </h3>
            <p>
              Die Passwortabfrage beim Start erfolgt vollständig lokal in deinem Browser per
              kryptografischer Hash-Prüfung (SHA-256). Es werden keine Eingaben an einen Server
              übertragen oder gespeichert. Auch Gamepad-Signale (Web Gamepad API), 3D-Grafik
              (WebGL) und Ton-/Musikwiedergabe werden ausschließlich lokal auf deinem Gerät
              verarbeitet.
            </p>
          </section>

          <section className="p-3.5 rounded-xl bg-white/5 border border-white/10">
            <h3 className="font-display font-bold text-amber-200 mb-1">
              6. Deine Rechte nach der DSGVO
            </h3>
            <p>
              Soweit personenbezogene Daten verarbeitet werden (insbesondere technisch durch das
              Hosting über GitHub Pages), stehen dir nach der DSGVO Rechte auf Auskunft (Art. 15),
              Berichtigung (Art. 16), Löschung (Art. 17), Einschränkung der Verarbeitung (Art. 18),
              Widerspruch (Art. 21) sowie das Recht auf Beschwerde bei einer zuständigen
              Datenschutzaufsichtsbehörde (Art. 77 DSGVO) zu.
            </p>
          </section>
        </div>

        <div className="mt-4 pt-3 border-t border-white/10 flex justify-end">
          <button
            type="button"
            onClick={() => setPrivacyOpen(false)}
            className="px-5 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-400 text-slate-950 font-display font-bold text-xs tracking-wide hover:brightness-110 transition"
          >
            Verstanden
          </button>
        </div>
      </div>
    </div>
  );
};
