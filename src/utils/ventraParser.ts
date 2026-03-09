import Papa from "papaparse";
import * as XLSX from 'xlsx';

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
    recommendations: {
        insightText: string;
        savedAmount: number;
        optimalPlan: string;
    };
    dateRange: string;
    totalDays: number;
    vehicleBreakdown: { name: string; value: number }[];
}

export const parseVentraFile = async (file: File): Promise<TransitStats> => {
    const fileName = file.name.toLowerCase();

    if (fileName.endsWith('.csv')) {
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
                }
            });
        });
    } else if (fileName.endsWith('.xlsx') || fileName.endsWith('.xls')) {
        const data = await file.arrayBuffer();
        const workbook = XLSX.read(data, { type: 'array' });
        const firstSheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[firstSheetName];

        // Convert sheet to JSON array, forced to strings like PapaParse
        const json = XLSX.utils.sheet_to_json(worksheet, { raw: false, defval: "" });
        return processTransactions(json as any[]);
    } else {
        throw new Error("Unsupported file format. Please upload a CSV or Excel file.");
    }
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
            const dateVal = row[dateKey];
            const amountVal = row[amountKey];

            // Safely parse Amount
            let amount = 0;
            if (typeof amountVal === 'number') {
                amount = amountVal;
            } else if (typeof amountVal === 'string') {
                amount = parseFloat(amountVal.replace(/[^0-9.-]+/g, ""));
            }

            // Often Ventra shows fares as negative or positive, let's treat fares as positive spending
            if (amount < 0) amount = Math.abs(amount);

            // Safely parse Date
            let dateObj = new Date(dateVal);
            if (typeof dateVal === 'number') {
                // Approximate excel date conversion just in case raw: false missed it
                dateObj = new Date((dateVal - 25569) * 86400 * 1000);
            }

            transactions.push({
                date: dateObj,
                type: typeKey ? String(row[typeKey]) : "Unknown",
                description: String(row[descKey]).trim(),
                amount: amount || 0,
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

    // Train vs Bus Breakdown
    let busRides = 0;
    let trainRides = 0;

    rides.forEach((ride) => {
        const routeLower = ride.description.toLowerCase();
        if (routeLower.includes("bus")) {
            busRides++;
        } else if (routeLower.includes("station") || routeLower.includes("-") || routeLower.includes("line")) {
            // reasonable heuristic for CTA trains
            trainRides++;
        } else {
            // Check if it starts with a number (like "65 Grand") - usually buses
            if (/^\d/.test(routeLower)) {
                busRides++;
            } else {
                // Default fallback
                trainRides++;
            }
        }
    });

    const vehicleBreakdown = [
        { name: 'Bus', value: busRides },
        { name: 'Train', value: trainRides }
    ];

    // Sort rides to calculate pass efficiency chronologically
    rides.sort((a, b) => a.date.getTime() - b.date.getTime());

    // Simulate 30-Day Pass ($75)
    let pass30Cost = 0;
    let pass30Expiry = 0;
    rides.forEach(ride => {
        if (ride.date.getTime() > pass30Expiry) {
            pass30Cost += 75;
            // 30 days in milliseconds
            pass30Expiry = ride.date.getTime() + 30 * 24 * 60 * 60 * 1000;
        }
    });

    // Simulate 7-Day Pass ($20)
    let pass7Cost = 0;
    let pass7Expiry = 0;
    rides.forEach(ride => {
        if (ride.date.getTime() > pass7Expiry) {
            pass7Cost += 20;
            // 7 days in milliseconds
            pass7Expiry = ride.date.getTime() + 7 * 24 * 60 * 60 * 1000;
        }
    });

    let optimalPlan = "Pay-as-you-go";
    let savedAmount = 0;
    let insightText = "You're optimizing perfectly! Pay-as-you-go is your cheapest option for this travel pattern.";

    const minCost = Math.min(totalSpent, pass30Cost, pass7Cost);

    if (minCost < totalSpent) {
        if (pass30Cost <= pass7Cost && pass30Cost < totalSpent) {
            optimalPlan = "30-Day Pass";
            savedAmount = totalSpent - pass30Cost;
            insightText = `Consider buying 30-Day Passes ($75). Based on this history, you could have saved $${savedAmount.toFixed(2)}.`;
        } else if (pass7Cost < totalSpent) {
            optimalPlan = "7-Day Pass";
            savedAmount = totalSpent - pass7Cost;
            insightText = `Consider buying 7-Day Passes ($20). Based on this history, you could have saved $${savedAmount.toFixed(2)}.`;
        }
    }

    const firstRide = rides[0];
    const lastRide = rides[rides.length - 1];
    const totalDays = firstRide && lastRide ? Math.ceil((lastRide.date.getTime() - firstRide.date.getTime()) / (1000 * 60 * 60 * 24)) + 1 : 0;

    // Format dates nicely, e.g. Oct 12, 2025
    const formatDate = (d: Date) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    const dateRange = firstRide && lastRide ? `${formatDate(firstRide.date)} - ${formatDate(lastRide.date)}` : "No dates available";

    return {
        totalRides,
        totalSpent,
        topRoutes,
        dailyActivity,
        recommendations: {
            insightText,
            savedAmount,
            optimalPlan
        },
        dateRange,
        totalDays,
        vehicleBreakdown
    };
};
