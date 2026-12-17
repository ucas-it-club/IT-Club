import {
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type ElementType,
  type ReactNode,
} from "react";

const noSubscribe = () => () => {};

export function Reveal({
  children,
  index = 0,
  as: Tag = "div",
  className = "",
}: {
  children: ReactNode;
  index?: number;
  as?: ElementType;
  className?: string;
}) {
  const ref = useRef<HTMLElement>(null);
  const hydrating = useSyncExternalStore(
    noSubscribe,
    () => false,
    () => true,
  );
  const fromServer = useRef(hydrating);
  const [shown, setShown] = useState(false);
  const [waiting, setWaiting] = useState(false);
  useLayoutEffect(() => {
    const node = ref.current;

    if (!node) return;

    if (fromServer.current && node.getBoundingClientRect().top < window.innerHeight) {
      setShown(true);
      return;
    }
    setWaiting(true);

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setShown(true);
          observer.disconnect();
        }
      },
      { rootMargin: "0px 0px -12% 0px" },
    );

    observer.observe(node);

    return () => observer.disconnect();
  }, []);

  return (
    <Tag
      ref={ref}
      className={`club-reveal ${waiting ? "is-waiting" : ""} ${shown ? "is-shown" : ""} ${className}`}
      style={index ? ({ "--i": index } as CSSProperties) : undefined}
    >
      {children}
    </Tag>
  );
}
