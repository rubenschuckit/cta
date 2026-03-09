import Papa from "papaparse";

export interface VentraTransaction {
    date: Date;
    type: string;
    description: string;
    amount: number;
}

export interface TransitStats {
    totalRides: number;
    totalSpent: number;
    topRoutes: { route: string; count: number }[];
    dailyActivity: { date: string; count: number }[];
}

export const parseVentraCSV = (file: File): Promise<TransitStats> => {
    return new Promise((resolve, reject) => {
        Papa.parse(file, {
            header: true,
            skipEmptyLines: true,
            complete: (results) => {
                const stats = processTransactions(results.data as any[]);
                resolve(stats);
            },
            error: (error) => {
                reject(error);
            },
        });
    });
};

const processTransactions = (data: any[]): TransitStats => {
    const transactions: VentraTransaction[] = [];

    // Need to be flexible with column names because Ventra exports might change
    // We'll look for strings matching 'date', 'type', 'description', 'amount'

    data.forEach((row) => {
        const keys = Object.keys(row);
        const dateKey = keys.find(
            (k) =>
                k.toLowerCase().includes("date") || k.toLowerCase().includes("time"),
        );
        const typeKey = keys.find(
            (k) =>
                k.toLowerCase().includes("type") ||
                k.toLowerCase().includes("transaction"),
        );
        const descKey = keys.find(
            (k) =>
                k.toLowerCase().includes("description") ||
                k.toLowerCase().includes("route") ||
                k.toLowerCase().includes("location"),
        );
        const amountKey = keys.find(
            (k) =>
                k.toLowerCase().includes("amount") || k.toLowerCase().includes("fare"),
        );

        if (dateKey && descKey && amountKey) {
            const dateStr = row[dateKey];
            const amountStr = row[amountKey];

            // Parse Amount: remove $ and negative signs for spending
            let amount = parseFloat(amountStr.replace(/[^0-9.-]+/g, ""));
            // Often Ventra shows fares as negative or positive, let's treat fares as positive spending
            if (amount < 0) amount = Math.abs(amount);

            transactions.push({
                date: new Date(dateStr),
                type: typeKey ? row[typeKey] : "Unknown",
                description: row[descKey].trim(),
                amount: amount,
            });
        }
    });

    // Filter for actual rides vs value loads
    // Typically rides have descriptions like "Bus 146", "Logan Square Station", etc.
    // Value loads have descriptions like "Load Value", "Online Payment", "Vending Machine"
    // Filtering for actual rides vs value loads
    const loadKeywords = ["load", "payment", "vending", "website", "bonus"];

    const rides = transactions.filter((t) => {
        const descLower = t.description.toLowerCase();
        const isLoad = loadKeywords.some((kw) => descLower.includes(kw));
        // Also, if type column exists, check if it's "Fare" or "Pass"
        const typeLower = t.type.toLowerCase();
        const isFare = typeLower.includes("fare") || typeLower.includes("transfer");

        return isFare || (!isLoad && t.amount > 0 && t.amount < 15); // crude heuristic if type missing
    });

    const totalRides = rides.length;
    const totalSpent = rides.reduce((sum, ride) => sum + ride.amount, 0);

    // Top Routes
    const routeCounts: Record<string, number> = {};
    rides.forEach((ride) => {
        let route = ride.description;
        // Cleanup names
        route = route.replace(/Station.*/i, "Station").trim();
        routeCounts[route] = (routeCounts[route] || 0) + 1;
    });

    const topRoutes = Object.entries(routeCounts)
        .map(([route, count]) => ({ route, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 5);

    // Daily Activity Chart (for Heatmap/Bar chart)
    const dailyCounts: Record<string, number> = {};
    rides.forEach((ride) => {
        const day = ride.date.toISOString().split("T")[0]; // YYYY-MM-DD
        if (day !== "NaN-NaN-NaN") {
            dailyCounts[day] = (dailyCounts[day] || 0) + 1;
        }
    });

    const dailyActivity = Object.entries(dailyCounts)
        .map(([date, count]) => ({ date, count }))
        .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

    return {
        totalRides,
        totalSpent,
        topRoutes,
        dailyActivity,
    };
};
