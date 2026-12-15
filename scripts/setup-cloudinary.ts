/**
 * npm run setup:cloudinary
 *
 * Creates or fixes the upload preset that generated ads are saved with. Run it
 * once per Cloudinary account. It is safe to run again.
 */
import "dotenv/config";
import { getCloudinary } from "../lib/cloudinary/client";
import { RESULTS_FOLDER, RESULTS_PRESET } from "../lib/cloudinary/generations";

const settings = {
  unsigned: false,
  overwrite: false,
  use_filename: false,
  unique_filename: false,
  // The account uses dynamic folders, so the public id's path alone would leave the file in the root.
  asset_folder: RESULTS_FOLDER,
  // The generation API ignores this today, so lib/jobs/ also renames each image to authenticated.
  type: "authenticated",
};

async function main() {
  const { sdk } = getCloudinary();
  const exists = await sdk.api.upload_preset(RESULTS_PRESET).then(
    () => true,
    (error: { error?: { http_code?: number } }) => {
      if (error.error?.http_code === 404) return false;
      throw error;
    },
  );
  if (exists) await sdk.api.update_upload_preset(RESULTS_PRESET, settings);
  else await sdk.api.create_upload_preset({ name: RESULTS_PRESET, ...settings });
  console.log(`${exists ? "Updated" : "Created"} the upload preset ${RESULTS_PRESET}.`);
  console.log(JSON.stringify(await sdk.api.upload_preset(RESULTS_PRESET), null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
