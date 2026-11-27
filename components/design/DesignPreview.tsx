import { NetworkImage } from "@/components/network/NetworkUI";
import { MaterialIcons } from "@expo/vector-icons";
import type {
  DesignPage,
  DesignSlot,
  SiteBlock,
  SiteDesign,
} from "@shared/site-design";
import { getNetworkFontFamily } from "@/lib/network-design";
import { safeDesignUrl } from "@/lib/network-design-helpers";

const pageLabels: Record<DesignPage, string> = {
  feed: "Akış",
  discover: "Keşfet",
  profile: "Üye profili",
  messages: "Mesajlar",
};

const slotLabels: Record<DesignSlot, string> = {
  top: "Üst alan",
  bottom: "Alt alan",
  sidebar: "Yan alan",
};

export function DesignPreview({
  design,
  page,
  scheme,
  phone,
}: {
  design: SiteDesign;
  page: DesignPage;
  scheme: "light" | "dark";
  phone: boolean;
}) {
  const colors = design[scheme];
  const fontFamily = getNetworkFontFamily(design.font);
  const blocksFor = (slot: DesignSlot) =>
    design.blocks.filter(
      (block) => block.page === page && block.slot === slot && block.enabled,
    );
  return (
    <div
      className={
        phone ? "design-preview design-preview-phone" : "design-preview"
      }
      style={{
        backgroundColor: colors.background,
        color: colors.text,
        fontFamily,
        borderColor: colors.border,
        borderRadius: design.radius,
      }}
    >
      <div
        className="design-preview-nav"
        style={{
          backgroundColor: colors.surface,
          borderBottomColor: colors.border,
        }}
      >
        <span className="design-preview-mark" style={{ color: colors.accent }}>
          N
        </span>
        <span style={{ fontWeight: 800 }}>{pageLabels[page]}</span>
        <span style={{ color: colors.muted, fontSize: 12 }}>
          Tasarım taslağı
        </span>
      </div>
      <div
        style={{
          display: "flex",
          gap: 16,
          padding: 12,
          borderBottom: `1px solid ${colors.border}`,
        }}
      >
        {Object.entries(design.icons).map(([key, icon]) => (
          <span key={key} title={key}>
            <MaterialIcons name={icon} color={colors.navy} size={20} />
          </span>
        ))}
      </div>
      <PreviewBlocks
        blocks={blocksFor("top")}
        colors={colors}
        radius={design.radius}
      />
      <div className="design-preview-body">
        <main className="design-preview-main">
          <div
            className="design-preview-heading"
            style={{ borderBottomColor: colors.border }}
          >
            <span style={{ fontSize: 21, fontWeight: 800 }}>
              {pageLabels[page]}
            </span>
            <span style={{ color: colors.muted, fontSize: 12 }}>
              Gerçek üye içeriği bu alanda görünür
            </span>
          </div>
          <div
            className="design-preview-content"
            style={{
              backgroundColor: colors.surface,
              borderColor: colors.border,
            }}
          >
            <div
              className="design-preview-content-line"
              style={{ backgroundColor: colors.elevated }}
            />
            <div
              className="design-preview-content-line short"
              style={{ backgroundColor: colors.elevated }}
            />
            <p style={{ color: colors.muted, margin: 0 }}>
              Temsili içerik alanı — sahte üye, gönderi veya mesaj gösterilmez.
            </p>
          </div>
        </main>
        <aside className="design-preview-sidebar">
          <span style={{ color: colors.muted, fontSize: 11, fontWeight: 800 }}>
            {slotLabels.sidebar}
          </span>
          <PreviewBlocks
            blocks={blocksFor("sidebar")}
            colors={colors}
            radius={design.radius}
          />
        </aside>
      </div>
      <PreviewBlocks
        blocks={blocksFor("bottom")}
        colors={colors}
        radius={design.radius}
      />
    </div>
  );
}

function PreviewBlocks({
  blocks,
  colors,
  radius,
}: {
  blocks: SiteBlock[];
  colors: SiteDesign["light"];
  radius: number;
}) {
  if (!blocks.length) return null;
  return (
    <div className="design-preview-blocks">
      {blocks.map((block) => (
        <PreviewBlock
          key={block.id}
          block={block}
          colors={colors}
          radius={radius}
        />
      ))}
    </div>
  );
}

function PreviewBlock({
  block,
  colors,
  radius,
}: {
  block: SiteBlock;
  colors: SiteDesign["light"];
  radius: number;
}) {
  const url = safeDesignUrl(block.url);
  if (block.type === "spacer") return <div style={{ height: block.height }} />;
  if (block.type === "divider") {
    return (
      <div
        style={{ borderTop: `1px solid ${colors.border}`, margin: "8px 0" }}
      />
    );
  }
  if (block.type === "image") {
    return (
      <div
        className="design-preview-image"
        style={{
          height: block.height,
          backgroundColor: colors.elevated,
          borderColor: colors.border,
          borderRadius: radius,
        }}
      >
        {block.mediaId ? (
          <NetworkImage
            mediaId={block.mediaId}
            accessibilityLabel={block.title}
            style={{ width: "100%", height: "100%" }}
          />
        ) : (
          <span style={{ color: colors.muted }}>Görsel bant · boş</span>
        )}
      </div>
    );
  }
  if (block.type === "ad") {
    return (
      <div
        className="design-preview-ad"
        style={{
          borderColor: colors.border,
          backgroundColor: colors.elevated,
          borderRadius: radius,
        }}
      >
        <span style={{ color: colors.navy, fontWeight: 800 }}>
          {block.title}
        </span>
        <small style={{ color: colors.muted }}>Yer tutucu</small>
      </div>
    );
  }
  return (
    <button
      type="button"
      className="design-preview-button"
      onClick={() => undefined}
      title={url ?? "Güvenli bağlantı yok"}
      style={{
        backgroundColor: colors.accent,
        color: colors.surface,
        borderRadius: radius,
      }}
    >
      <MaterialIcons name={block.icon} size={18} color={colors.surface} />{" "}
      {block.title}
    </button>
  );
}
