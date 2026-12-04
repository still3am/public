export const LOGO_URL =
"https://media.base44.com/images/public/6a5676aa61ea8a51237aa4ee/89dfc5da1_IMG_9177.png";

/** @param {any} props */
export default function Logo({ size = 34, width, className = "" }) {
  return (
    <img
      src={LOGO_URL}
      alt="PUBLIC."
      className={`logo-dark-invert hidden ${className}`}
      style={width != null ? { width, height: "auto", display: "block" } : { height: size, width: "auto", display: "block" }}
      draggable={false} />);


}