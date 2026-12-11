import { expectNoA11yViolations } from "@ui/test/a11y";
import { describe, it } from "vite-plus/test";

import { Badge } from "@ui/components/ui/badge";
import { Button } from "@ui/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "./card";

describe("Card", () => {
  it("keeps a title, description, and body accessible", async () => {
    await expectNoA11yViolations(() => (
      <Card>
        <CardHeader>
          <CardTitle>Alta Via 1</CardTitle>
          <CardDescription>Dolomites, Italy · 12 days</CardDescription>
        </CardHeader>
        <CardContent>
          <p>A high route between rifugi, with via ferrata sections near the northern end.</p>
        </CardContent>
      </Card>
    ));
  });

  it("keeps the small size accessible", async () => {
    await expectNoA11yViolations(() => (
      <Card size="sm">
        <CardHeader>
          <CardTitle>Tour du Mont Blanc</CardTitle>
          <CardDescription>France, Italy, Switzerland · 11 days</CardDescription>
        </CardHeader>
      </Card>
    ));
  });

  it("keeps a header action and footer controls accessible", async () => {
    await expectNoA11yViolations(() => (
      <Card>
        <CardHeader>
          <CardTitle>West Highland Way</CardTitle>
          <CardDescription>Scotland · 8 days</CardDescription>
          <CardAction>
            <Badge variant="secondary">Moderate</Badge>
          </CardAction>
        </CardHeader>
        <CardContent>
          <p>Lowland lochs to the Highlands, mostly on old tracks.</p>
        </CardContent>
        <CardFooter>
          <Button>Start planning</Button>
          <Button variant="ghost" class="ml-auto">
            Later
          </Button>
        </CardFooter>
      </Card>
    ));
  });
});
