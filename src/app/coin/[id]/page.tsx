import type { Metadata } from "next";
import { CoinPage } from "@/components/CoinPage";

type Props = PageProps<"/coin/[id]">;

const readId = async (params: Props["params"]) => decodeURIComponent((await params).id).toUpperCase();

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: `${await readId(params)} grafik ve analiz` };
}

export default async function Page({ params }: Props) {
  return <CoinPage id={await readId(params)} />;
}
