import { publicError } from "../lib/public-error";
import { seedDemo } from "../lib/server/seed";

seedDemo()
  .then((summary) => {
    console.log(summary);
    process.exit(0);
  })
  .catch((error: unknown) => {
    console.error(publicError(error, "Seed failed."));
    process.exit(1);
  });
