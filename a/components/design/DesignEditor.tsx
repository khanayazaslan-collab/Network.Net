import * as ImagePicker from "expo-image-picker";
import { useCallback, useEffect, useMemo, useState } from "react";
import type {
  DesignFont,
  DesignIcon,
  DesignPage,
  DesignSlot,
  SiteBlock,
  SiteDesign,
  SitePalette,
} from "@shared/site-design";
import {
  DEFAULT_SITE_DESIGN,
  DESIGN_FONTS,
  DESIGN_ICONS,
  DESIGN_PAGES,
  DESIGN_SLOTS,
} from "@shared/site-design";
import {
  apiErrorMessage,
  getAdminSiteDesign,
  pickedAssetToBase64,
  publishAdminSiteDesign,
  revertAdminSiteDesign,
  saveAdminSiteDesign,
  uploadMedia,
} from "@/lib/network-api";
import { useNetworkAuth } from "@/lib/network-auth";
import {
  blockTypeLabel,
  DESIGN_PALETTE_KEYS,
  makeDesignBlock,
  moveDesignBlock,
  normalizeSiteDesign,
  reorderDesignBlocks,
  safeDesignUrl,
} from "@/lib/network-design-helpers";
import {
  canEditDesign,
  canPublishDesign,
  getNetworkFontFamily,
  useNetworkDesign,
} from "@/lib/network-design";
import { DesignPreview } from "./DesignPreview";
import "./design-editor.css";

const pageLabels: Record<DesignPage, string> = {
  feed: "Akış",
  discover: "Keşfet",
  profile: "Profil",
  messages: "Mesajlar",
};

const slotLabels: Record<DesignSlot, string> = {
  top: "Üst",
  bottom: "Alt",
  sidebar: "Yan",
};

const fontLabels: Record<DesignFont, string> = {
  sans: "Sistem sans",
  serif: "Georgia / serif",
  rounded: "Sistem yuvarlak",
};

const paletteLabels: Record<keyof SitePalette, string> = {
  background: "Zemin",
  surface: "Yüzey",
  elevated: "Yükseltilmiş",
  text: "Metin",
  muted: "İkincil metin",
  border: "Çizgi",
  accent: "Kırmızı aksiyon",
  accentSoft: "Aksiyon arka planı",
  navy: "Lacivert iskelet",
  success: "Başarı",
  error: "Hata",
  warning: "Uyarı",
};

const blockTypes: SiteBlock["type"][] = [
  "ad",
  "button",
  "image",
  "spacer",
  "divider",
];

export function DesignEditor() {
  const { user } = useNetworkAuth();
  const { refresh: refreshPublished } = useNetworkDesign();
  const canEdit = canEditDesign(user);
  const canPublish = canPublishDesign(user);
  const [draft, setDraft] = useState<SiteDesign>(DEFAULT_SITE_DESIGN);
  const [savedDraft, setSavedDraft] = useState<SiteDesign>(DEFAULT_SITE_DESIGN);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<
    "save" | "publish" | "revert" | "upload" | null
  >(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [page, setPage] = useState<DesignPage>("feed");
  const [slot, setSlot] = useState<DesignSlot>("top");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [scheme, setScheme] = useState<"light" | "dark">("light");
  const [phone, setPhone] = useState(false);
  const [urlDraft, setUrlDraft] = useState("");

  const load = useCallback(async () => {
    if (!canEdit) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const state = await getAdminSiteDesign();
      const nextDraft = normalizeSiteDesign(state.draft);
      setDraft(nextDraft);
      setSavedDraft(nextDraft);
      setRevision(state.revision);
      setSelectedId(nextDraft.blocks[0]?.id ?? null);
    } catch (cause) {
      setError(apiErrorMessage(cause, "Tasarım taslağı alınamadı."));
    } finally {
      setLoading(false);
    }
  }, [canEdit]);

  useEffect(() => {
    load().catch(() => undefined);
  }, [load]);

  const selectedBlock = useMemo(
    () => draft.blocks.find((block) => block.id === selectedId) ?? null,
    [draft.blocks, selectedId],
  );
  const pageBlocks = useMemo(
    () => draft.blocks.filter((block) => block.page === page),
    [draft.blocks, page],
  );
  const dirty = JSON.stringify(draft) !== JSON.stringify(savedDraft);

  useEffect(() => {
    if (!dirty) return;
    const leave = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", leave);
    return () => window.removeEventListener("beforeunload", leave);
  }, [dirty]);

  useEffect(() => {
    setUrlDraft(selectedBlock?.url ?? "");
  }, [selectedBlock?.id, selectedBlock?.url]);

  const setDraftValue = (next: (current: SiteDesign) => SiteDesign) => {
    setDraft((current) => next(current));
    setNotice(null);
  };

  const updateBlock = (patch: Partial<SiteBlock>) => {
    if (!selectedId) return;
    setDraftValue((current) => ({
      ...current,
      blocks: current.blocks.map((block) =>
        block.id === selectedId ? { ...block, ...patch } : block,
      ),
    }));
  };

  const addBlock = (type: SiteBlock["type"]) => {
    if (draft.blocks.length >= 40) {
      setError("Bir tasarımda en fazla 40 blok olabilir.");
      return;
    }
    const block = makeDesignBlock(type, page, slot, draft.blocks.length + 1);
    setDraftValue((current) => ({
      ...current,
      blocks: [...current.blocks, block],
    }));
    setSelectedId(block.id);
  };

  const deleteSelected = () => {
    if (!selectedId) return;
    setDraftValue((current) => ({
      ...current,
      blocks: current.blocks.filter((block) => block.id !== selectedId),
    }));
    setSelectedId(null);
  };

  const moveSelected = (direction: -1 | 1) => {
    if (!selectedId) return;
    setDraftValue((current) => ({
      ...current,
      blocks: moveDesignBlock(current.blocks, selectedId, direction),
    }));
  };

  const save = async () => {
    if (!canEdit || busy) return;
    setBusy("save");
    setError(null);
    setNotice(null);
    try {
      const state = await saveAdminSiteDesign(
        normalizeSiteDesign(draft),
        revision,
      );
      const nextDraft = normalizeSiteDesign(state.draft);
      setDraft(nextDraft);
      setSavedDraft(nextDraft);
      setRevision(state.revision);
      setNotice(
        "Taslak kaydedildi. Yayına almak için ayrıca Yayına al seçeneğini kullan.",
      );
    } catch (cause) {
      if ((cause as { status?: number }).status === 409) {
        setError(
          "Taslak revizyonu değişti. Önce Yenile ile güncel sürümü alıp tekrar dene.",
        );
      } else setError(apiErrorMessage(cause, "Taslak kaydedilemedi."));
    } finally {
      setBusy(null);
    }
  };

  const publish = async () => {
    if (!canPublish || busy) return;
    if (dirty) {
      setError("Yayınlamadan önce değişiklikleri Taslağı kaydet ile kaydet.");
      return;
    }
    setBusy("publish");
    setError(null);
    setNotice(null);
    try {
      const state = await publishAdminSiteDesign(revision);
      const nextDraft = normalizeSiteDesign(state.draft);
      setDraft(nextDraft);
      setSavedDraft(nextDraft);
      setRevision(state.revision);
      await refreshPublished();
      setNotice("Yeni görünüm yayınlandı.");
    } catch (cause) {
      if ((cause as { status?: number }).status === 409) {
        setError(
          "Yayın revizyonu değişti. Önce Yenile ile güncel sürümü alıp tekrar dene.",
        );
      } else setError(apiErrorMessage(cause, "Görünüm yayınlanamadı."));
    } finally {
      setBusy(null);
    }
  };

  const revert = async () => {
    if (!canPublish || busy) return;
    if (
      dirty &&
      !window.confirm(
        "Kaydedilmemiş taslağınız yerine önceki yayın geri yüklenecek. Devam edilsin mi?",
      )
    )
      return;
    setBusy("revert");
    setError(null);
    setNotice(null);
    try {
      const state = await revertAdminSiteDesign(revision);
      const nextDraft = normalizeSiteDesign(state.draft);
      setDraft(nextDraft);
      setSavedDraft(nextDraft);
      setRevision(state.revision);
      await refreshPublished();
      setNotice("Son yayınlanan görünüm geri yüklendi.");
    } catch (cause) {
      if ((cause as { status?: number }).status === 409) {
        setError(
          "Geri alma revizyonu değişti. Önce Yenile ile güncel sürümü alıp tekrar dene.",
        );
      } else setError(apiErrorMessage(cause, "Görünüm geri alınamadı."));
    } finally {
      setBusy(null);
    }
  };

  const uploadDesignImage = async () => {
    if (!selectedBlock || selectedBlock.type !== "image" || busy) return;
    setBusy("upload");
    setError(null);
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: false,
        quality: 1,
        selectionLimit: 1,
        base64: true,
      });
      if (result.canceled || !result.assets[0]) return;
      const encoded = await pickedAssetToBase64(result.assets[0]);
      const uploaded = await uploadMedia(
        encoded.data,
        encoded.mimeType,
        "design",
      );
      updateBlock({ mediaId: uploaded.mediaId });
      setNotice("Görsel taslağa eklendi. Değişikliği kaydetmeyi unutma.");
    } catch (cause) {
      setError(apiErrorMessage(cause, "Görsel yüklenemedi."));
    } finally {
      setBusy(null);
    }
  };

  const updatePalette = (key: keyof SitePalette, value: string) => {
    if (!/^#[0-9a-fA-F]{6}$/.test(value)) return;
    setDraftValue((current) => ({
      ...current,
      [scheme]: { ...current[scheme], [key]: value },
    }));
  };

  const updateUrl = () => {
    const safe = safeDesignUrl(urlDraft);
    if (urlDraft.trim() && !safe) {
      setError(
        "Bağlantı yalnızca güvenli HTTPS veya uygulama içi / yolu olabilir.",
      );
      setUrlDraft(selectedBlock?.url ?? "");
      return;
    }
    updateBlock({ url: safe ?? "" });
  };

  const handleDrop = (targetId: string) => {
    if (!selectedId || selectedId === targetId) return;
    setDraftValue((current) => ({
      ...current,
      blocks: reorderDesignBlocks(current.blocks, selectedId, targetId),
    }));
  };

  if (!canEdit) {
    return (
      <div className="design-studio">
        <div className="design-studio-header">
          <div className="design-studio-brand">
            <img
              className="design-studio-mark"
              src="/network-192.png"
              alt="NETWORK"
            />
            <div>
              <div className="design-studio-title">NETWORK görsel stüdyosu</div>
              <div className="design-studio-subtitle">
                Bu alan tasarım düzenleme izni olan görevlilere açıktır.
              </div>
            </div>
          </div>
        </div>
        <div className="design-studio-status error">
          Tasarım düzenleme iznin bulunmuyor.
        </div>
      </div>
    );
  }

  return (
    <div
      className="design-studio"
      style={{ fontFamily: getNetworkFontFamily(draft.font) }}
    >
      <header className="design-studio-header">
        <div className="design-studio-brand">
          <img
            className="design-studio-mark"
            src="/network-192.png"
            alt="NETWORK"
          />
          <div>
            <div className="design-studio-title">NETWORK görsel stüdyosu</div>
            <div className="design-studio-subtitle">
              Önizle, taslağı kaydet, sonra yayına al.
            </div>
          </div>
        </div>
        <div className="design-studio-actions">
          <button
            className="design-studio-button secondary"
            type="button"
            onClick={() => {
              if (
                !dirty ||
                window.confirm("Kaydedilmemiş değişiklikler silinsin mi?")
              )
                void load();
            }}
            disabled={loading || Boolean(busy)}
          >
            Yenile
          </button>
          <button
            className="design-studio-button ghost"
            type="button"
            onClick={revert}
            disabled={!canPublish || Boolean(busy)}
          >
            Son yayına dön
          </button>
          <button
            className="design-studio-button secondary"
            type="button"
            onClick={save}
            disabled={!dirty || Boolean(busy)}
          >
            {busy === "save" ? "Kaydediliyor…" : "Taslağı kaydet"}
          </button>
          <button
            className="design-studio-button"
            type="button"
            onClick={publish}
            disabled={!canPublish || dirty || Boolean(busy)}
          >
            {busy === "publish" ? "Yayınlanıyor…" : "Yayına al"}
          </button>
        </div>
      </header>
      {loading ? (
        <div className="design-studio-status">Tasarım yükleniyor…</div>
      ) : null}
      {error ? (
        <div className="design-studio-status error" role="alert">
          {error}
        </div>
      ) : null}
      {notice ? (
        <div className="design-studio-status success">{notice}</div>
      ) : null}
      {dirty ? (
        <div className="design-studio-status">
          Kaydedilmemiş değişiklikler var. Yayınlama için önce taslağı kaydet.
        </div>
      ) : null}
      <div className="design-studio-layout">
        <aside className="design-studio-panel">
          <h2>Sayfalar</h2>
          <div className="design-page-list">
            {DESIGN_PAGES.map((item) => (
              <button
                key={item}
                className={`design-page-button ${page === item ? "active" : ""}`}
                type="button"
                onClick={() => setPage(item)}
              >
                {pageLabels[item]}{" "}
                <span className="design-block-meta">
                  {draft.blocks.filter((block) => block.page === item).length}
                </span>
              </button>
            ))}
          </div>
          <h3>Blok alanı</h3>
          <div className="design-page-list">
            {DESIGN_SLOTS.map((item) => (
              <button
                key={item}
                className={`design-page-button ${slot === item ? "active" : ""}`}
                type="button"
                onClick={() => setSlot(item)}
              >
                {slotLabels[item]}
              </button>
            ))}
          </div>
          <h3>Bloklar</h3>
          <div className="design-block-list">
            {pageBlocks.length ? (
              pageBlocks.map((block) => (
                <button
                  key={block.id}
                  type="button"
                  draggable
                  onDragStart={() => setSelectedId(block.id)}
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={() => handleDrop(block.id)}
                  onClick={() => setSelectedId(block.id)}
                  className={`design-block-row ${selectedId === block.id ? "selected" : ""}`}
                >
                  <span>
                    {block.title}
                    <span className="design-block-meta">{` · ${slotLabels[block.slot]}`}</span>
                  </span>
                  <span className="design-block-meta">
                    {block.enabled ? "Açık" : "Kapalı"}
                  </span>
                </button>
              ))
            ) : (
              <div className="design-empty">
                Bu sayfada henüz blok yok. Aşağıdan güvenli bir blok
                ekleyebilirsin.
              </div>
            )}
          </div>
          <h3>Blok ekle</h3>
          <div className="design-add-grid">
            {blockTypes.map((type) => (
              <button key={type} type="button" onClick={() => addBlock(type)}>
                + {blockTypeLabel(type)}
              </button>
            ))}
          </div>
          <p className="design-small-note">
            Silinen bloklar yalnızca taslakta kaldırılır. Auth, profil ve sosyal
            içerik bileşenleri bu stüdyodan silinemez.
          </p>
        </aside>
        <main className="design-studio-main">
          <div className="design-preview-toolbar">
            <strong>Temsili web önizleme</strong>
            <div className="design-preview-toggle">
              <button
                type="button"
                className={!phone ? "active" : ""}
                onClick={() => setPhone(false)}
              >
                Masaüstü
              </button>
              <button
                type="button"
                className={phone ? "active" : ""}
                onClick={() => setPhone(true)}
              >
                360px telefon
              </button>
            </div>
          </div>
          <div className="design-preview-shell">
            <DesignPreview
              design={draft}
              page={page}
              scheme={scheme}
              phone={phone}
            />
          </div>
        </main>
        <aside className="design-studio-panel right">
          <section>
            <h2>Tema</h2>
            <div className="design-field">
              <label htmlFor="design-scheme">Düzenleme modu</label>
              <select
                id="design-scheme"
                value={scheme}
                onChange={(event) =>
                  setScheme(event.target.value as "light" | "dark")
                }
              >
                <option value="light">Açık</option>
                <option value="dark">Koyu</option>
              </select>
            </div>
            <div className="design-field">
              <label htmlFor="design-font">Yazı ailesi</label>
              <select
                id="design-font"
                value={draft.font}
                onChange={(event) =>
                  setDraftValue((current) => ({
                    ...current,
                    font: event.target.value as DesignFont,
                  }))
                }
              >
                {DESIGN_FONTS.map((font) => (
                  <option key={font} value={font}>
                    {fontLabels[font]}
                  </option>
                ))}
              </select>
            </div>
            <div className="design-field">
              <label htmlFor="design-radius">
                Köşe yarıçapı · {draft.radius}px
              </label>
              <input
                id="design-radius"
                type="range"
                min="0"
                max="24"
                value={draft.radius}
                onChange={(event) =>
                  setDraftValue((current) => ({
                    ...current,
                    radius: Number(event.target.value),
                  }))
                }
              />
            </div>
          </section>
          <section>
            <h3>{scheme === "light" ? "Açık" : "Koyu"} renkler</h3>
            <div className="design-color-list">
              {DESIGN_PALETTE_KEYS.map((key) => (
                <div className="design-color-row" key={key}>
                  <span>{paletteLabels[key]}</span>
                  <div>
                    <input
                      type="color"
                      className="design-color-swatch"
                      aria-label={paletteLabels[key]}
                      value={draft[scheme][key]}
                      onChange={(event) =>
                        updatePalette(key, event.target.value)
                      }
                    />
                    <small>{draft[scheme][key]}</small>
                  </div>
                </div>
              ))}
            </div>
          </section>
          <section>
            <h3>Gezinme ikonları</h3>
            {(
              ["feed", "discover", "compose", "messages", "profile"] as const
            ).map((key) => (
              <div className="design-field" key={key}>
                <label htmlFor={`icon-${key}`}>
                  {key === "compose" ? "Paylaş" : pageLabels[key]}
                </label>
                <select
                  id={`icon-${key}`}
                  value={draft.icons[key]}
                  onChange={(event) =>
                    setDraftValue((current) => ({
                      ...current,
                      icons: {
                        ...current.icons,
                        [key]: event.target.value as DesignIcon,
                      },
                    }))
                  }
                >
                  {DESIGN_ICONS.map((icon) => (
                    <option key={icon} value={icon}>
                      {icon}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </section>
          <section>
            <h3>Seçili blok</h3>
            {selectedBlock ? (
              <>
                <div className="design-field">
                  <label htmlFor="block-title">Başlık</label>
                  <input
                    id="block-title"
                    value={selectedBlock.title}
                    maxLength={120}
                    onChange={(event) =>
                      updateBlock({ title: event.target.value.slice(0, 120) })
                    }
                  />
                </div>
                <div className="design-field">
                  <label htmlFor="block-page">Sayfa</label>
                  <select
                    id="block-page"
                    value={selectedBlock.page}
                    onChange={(event) =>
                      updateBlock({ page: event.target.value as DesignPage })
                    }
                  >
                    {DESIGN_PAGES.map((item) => (
                      <option key={item} value={item}>
                        {pageLabels[item]}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="design-field">
                  <label htmlFor="block-slot">Alan</label>
                  <select
                    id="block-slot"
                    value={selectedBlock.slot}
                    onChange={(event) =>
                      updateBlock({ slot: event.target.value as DesignSlot })
                    }
                  >
                    {DESIGN_SLOTS.map((item) => (
                      <option key={item} value={item}>
                        {slotLabels[item]}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="design-field">
                  <label htmlFor="block-height">
                    Yükseklik · {selectedBlock.height}px
                  </label>
                  <input
                    id="block-height"
                    type="range"
                    min="16"
                    max="600"
                    value={selectedBlock.height}
                    onChange={(event) =>
                      updateBlock({ height: Number(event.target.value) })
                    }
                  />
                </div>
                <div className="design-field-inline">
                  <input
                    id="block-enabled"
                    type="checkbox"
                    checked={selectedBlock.enabled}
                    onChange={(event) =>
                      updateBlock({ enabled: event.target.checked })
                    }
                  />
                  <label htmlFor="block-enabled">Blok görünür</label>
                </div>
                {selectedBlock.type === "button" ? (
                  <>
                    <div className="design-field">
                      <label htmlFor="block-icon">İkon</label>
                      <select
                        id="block-icon"
                        value={selectedBlock.icon}
                        onChange={(event) =>
                          updateBlock({
                            icon: event.target.value as DesignIcon,
                          })
                        }
                      >
                        {DESIGN_ICONS.map((icon) => (
                          <option key={icon} value={icon}>
                            {icon}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="design-field">
                      <label htmlFor="block-url">Güvenli bağlantı</label>
                      <input
                        id="block-url"
                        value={urlDraft}
                        placeholder="/ (uygulama içi) veya https://"
                        onChange={(event) => setUrlDraft(event.target.value)}
                        onBlur={updateUrl}
                      />
                    </div>
                  </>
                ) : null}
                {selectedBlock.type === "image" ? (
                  <button
                    className="design-studio-button ghost"
                    type="button"
                    onClick={uploadDesignImage}
                    disabled={busy === "upload"}
                  >
                    {busy === "upload"
                      ? "Yükleniyor…"
                      : selectedBlock.mediaId
                        ? "Görseli değiştir"
                        : "Görsel seç ve yükle"}
                  </button>
                ) : null}
                <div
                  className="design-studio-actions"
                  style={{ justifyContent: "flex-start", marginTop: 12 }}
                >
                  <button
                    className="design-studio-button ghost"
                    type="button"
                    onClick={() => moveSelected(-1)}
                  >
                    Yukarı
                  </button>
                  <button
                    className="design-studio-button ghost"
                    type="button"
                    onClick={() => moveSelected(1)}
                  >
                    Aşağı
                  </button>
                  <button
                    className="design-studio-button ghost"
                    type="button"
                    onClick={deleteSelected}
                  >
                    Sil
                  </button>
                </div>
              </>
            ) : (
              <div className="design-empty">
                Düzenlemek için soldan bir blok seç.
              </div>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
