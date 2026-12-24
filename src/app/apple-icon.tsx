import { ImageResponse } from "next/og";

export const size = {
  width: 180,
  height: 180,
};

export const contentType = "image/png";

/** Same geometry as /brand/datagrid-mark.svg, full-bleed because iOS rounds the corners. */
export default function AppleIcon() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex" }}>
        <svg width="180" height="180" viewBox="0 0 676 676">
          <rect width="676" height="676" fill="#0c1b2e" />
          <path d="M236.5 199.8A54 54 0 0 1 182.5 253.8A54 54 0 0 1 128.5 199.8A54 54 0 0 1 182.5 145.8A54 54 0 0 1 236.5 199.8Z" fill="#ff2a24" />
          <path
            fillRule="evenodd"
            d="M139.3 351A43.2 43.2 0 0 1 225.7 351L225.7 489.2A43.2 43.2 0 0 1 139.3 489.2ZM288.3 240.8L426.6 240.8A121 121 0 0 1 426.6 482.7L388.9 482.7A17.3 17.3 0 0 0 371.9 496.9A43.2 43.2 0 0 1 286.2 489.2L286.2 341.3A17.3 17.3 0 0 0 274.4 324.9A43.2 43.2 0 0 1 288.3 240.8ZM387.7 327.2L426.6 327.2A34.6 34.6 0 0 1 426.6 396.3L387.7 396.3A15.1 15.1 0 0 1 372.6 381.2L372.6 342.3A15.1 15.1 0 0 1 387.7 327.2Z"
            fill="#ffffff"
          />
        </svg>
      </div>
    ),
    size
  );
}
