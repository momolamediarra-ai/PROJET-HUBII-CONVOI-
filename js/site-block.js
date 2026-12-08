/**
 * BLOCAGE GLOBAL DU SITE — CORA EVENTS
 * Le site est désactivé depuis le 5 décembre 2026.
 * Ce script bloque l'accès même lorsque les fichiers HTML sont ouverts en mode statique.
 */
(function () {
    const SITE_BLOQUE = true;
    if (!SITE_BLOQUE) return;

    const style = document.createElement("style");
    style.id = "site-block-style";
    style.textContent = "html, body { visibility: hidden !important; background: #100E10 !important; }";
    (document.head || document.documentElement).appendChild(style);

    function afficherEcranBloque() {
        document.title = "Site clôturé | Convoi Petit Paradis — CORA EVENTS";
        document.body.className = "";
        document.body.removeAttribute("style");
        document.body.innerHTML = `
            <main style="max-width: 520px; width: 100%; background: #181517; border: 1.5px solid #C59A44; border-radius: 18px; padding: 40px 28px; text-align: center; box-shadow: 0 20px 50px rgba(0, 0, 0, 0.45); color: #FBF8F3; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">
                <div style="font-size: 46px; margin-bottom: 14px;">🔒</div>
                <span style="display: inline-block; background: rgba(220, 38, 38, 0.16); color: #FCA5A5; border: 1px solid rgba(248, 113, 113, 0.45); padding: 6px 14px; border-radius: 999px; font-size: 12px; font-weight: 700; letter-spacing: 0.8px; text-transform: uppercase; margin-bottom: 18px;">Site Désactivé</span>
                <h1 style="font-size: 24px; font-weight: 800; color: #FBF8F3; margin: 0 0 12px 0;">Site clôturé depuis le 5 décembre 2026</h1>
                <p style="font-size: 15px; line-height: 1.6; color: #D3CAD0; margin: 0 0 20px 0;">
                    Cette plateforme n'est plus active depuis le <strong>5 décembre 2026</strong>.
                    Les réservations et l'accès en ligne au Convoi Petit Paradis sont définitivement fermés.
                </p>
                <div style="background: rgba(197, 154, 68, 0.1); border: 1px dashed rgba(197, 154, 68, 0.45); border-radius: 10px; padding: 12px 16px; font-size: 13.5px; color: #DFBA73;">
                    CORA EVENTS — Pour toute question, contactez nos délégués au <strong>05 03 52 61 91</strong>.
                </div>
            </main>
        `;
        style.textContent = "html, body { visibility: visible !important; min-height: 100vh; margin: 0; padding: 24px; box-sizing: border-box; display: flex !important; align-items: center; justify-content: center; background: #100E10 !important; }";
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", afficherEcranBloque);
    } else {
        afficherEcranBloque();
    }
})();
