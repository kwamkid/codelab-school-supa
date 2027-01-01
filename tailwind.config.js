/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: ["class"],
  content: [
    "./pages/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./app/**/*.{ts,tsx}",
    "./src/**/*.{ts,tsx}",
  ],
  // เพิ่ม safelist เพื่อให้ Tailwind compile classes เหล่านี้แน่นอน
  safelist: [
    "active:scale-95",
    "active:scale-[0.97]",
    "active:transition-transform",
    "active:duration-75",
    "active:bg-primary/80",
    "active:bg-destructive/80",
    "active:bg-accent/80",
    "active:bg-secondary/70",
    "active:opacity-70",
  ],
  theme: {
    container: {
      center: true,
      padding: "2rem",
      screens: {
        "2xl": "1400px",
      },
    },
    extend: {
      colors: {
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
        cl: {
          red: {
            DEFAULT: "var(--cl-red)",
            600: "var(--cl-red-600)",
            50: "var(--cl-red-50)",
          },
          ink: "var(--cl-ink)",
          success: "var(--cl-success)",
          warning: "var(--cl-warning)",
          danger: "var(--cl-danger)",
          info: "var(--cl-info)",
          line: "var(--cl-line)",
        },
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
      // motion tokens of @kwamkid/ui: every transition-*/duration-*/ease-* in the app follows them
      transitionDuration: {
        DEFAULT: "var(--m-fast)",
        75: "var(--m-instant)",
        100: "var(--m-instant)",
        150: "var(--m-fast)",
        200: "var(--m-base)",
        300: "var(--m-slow)",
        500: "var(--m-pop)",
      },
      transitionTimingFunction: {
        DEFAULT: "var(--m-ease-out)",
        out: "var(--m-ease-out)",
        in: "var(--m-ease-in)",
        "in-out": "var(--m-ease-standard)",
      },
      keyframes: {
        "accordion-down": {
          from: { height: 0 },
          to: { height: "var(--radix-accordion-content-height)" },
        },
        "accordion-up": {
          from: { height: "var(--radix-accordion-content-height)" },
          to: { height: 0 },
        },
      },
      animation: {
        "accordion-down": "accordion-down var(--m-base) var(--m-ease-out)",
        "accordion-up": "accordion-up var(--m-fast) var(--m-ease-in)",
      },
    },
  },
  plugins: [require("tailwindcss-animate")],
};
