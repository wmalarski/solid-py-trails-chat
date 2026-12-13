import type { ComponentProps } from "@solidjs/web";
import { LoaderCircle } from "@ui/icons";
import { cn } from "@ui/lib/utils";

type SpinnerProps = ComponentProps<"svg">;

const Spinner = (props: SpinnerProps) => (
  <LoaderCircle
    role="status"
    aria-label="Loading"
    data-slot="spinner"
    {...props}
    class={cn("size-4 animate-spin", props.class)}
  />
);

export { Spinner, type SpinnerProps };
