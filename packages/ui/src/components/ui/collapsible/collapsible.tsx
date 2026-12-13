import type { ComponentProps } from "@solidjs/web";
import { cn } from "@ui/lib/utils";
import * as CollapsiblePrimitive from "@ui-sdk/solid/collapsible";
import { omit } from "solid-js";

type CollapsibleProps = Omit<ComponentProps<typeof CollapsiblePrimitive.Collapsible>, "class"> & {
  class?: string;
};
const Collapsible = (props: CollapsibleProps) => {
  const others = omit(props, "class");
  return (
    <CollapsiblePrimitive.Collapsible
      {...others}
      data-slot="collapsible"
      class={cn("flex flex-col", props.class)}
    />
  );
};

type CollapsibleTriggerProps = Omit<
  ComponentProps<typeof CollapsiblePrimitive.CollapsibleTrigger>,
  "class"
> & {
  class?: string;
};
const CollapsibleTrigger = (props: CollapsibleTriggerProps) => {
  const others = omit(props, "class", "children");
  return (
    <CollapsiblePrimitive.CollapsibleTrigger
      {...others}
      data-slot="collapsible-trigger"
      class={props.class}
    >
      {props.children}
    </CollapsiblePrimitive.CollapsibleTrigger>
  );
};

type CollapsibleContentProps = Omit<
  ComponentProps<typeof CollapsiblePrimitive.CollapsiblePanel>,
  "class"
> & {
  class?: string;
};
const CollapsibleContent = (props: CollapsibleContentProps) => {
  const others = omit(props, "class", "children");
  return (
    <CollapsiblePrimitive.CollapsiblePanel
      {...others}
      data-slot="collapsible-content"
      class={props.class}
    >
      {props.children}
    </CollapsiblePrimitive.CollapsiblePanel>
  );
};

export { Collapsible, CollapsibleContent, type CollapsibleContentProps, CollapsibleTrigger };
