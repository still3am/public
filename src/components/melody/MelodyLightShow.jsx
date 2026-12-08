const bursts = [
  { x: "26%", y: "35%", color: "#55e7ff", delay: "0ms" },
  { x: "73%", y: "29%", color: "#ff5b96", delay: "480ms" },
  { x: "54%", y: "61%", color: "#ffcf66", delay: "950ms" },
  { x: "18%", y: "67%", color: "#a6a0ff", delay: "1550ms" },
  { x: "80%", y: "65%", color: "#7dffc7", delay: "2050ms" },
];

export default function MelodyLightShow({ mode }) {
  return <div className="melody-light-show" data-show={mode} aria-hidden="true">
    {bursts.map(({ x, y, color, delay }) => (
      <div className="melody-show-burst" key={color} style={{
        "--show-x": x, "--show-y": y, "--show-color": color, "--show-delay": delay,
      }}>
        {mode === "fireworks" && Array.from({ length: 12 }, (_, index) => (
          <span key={index} style={{ "--show-angle": (index * 30) + "deg", "--show-distance": (42 + index % 3 * 14) + "px" }} />
        ))}
      </div>
    ))}
  </div>;
}
