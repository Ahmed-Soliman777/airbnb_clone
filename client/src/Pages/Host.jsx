import { useState } from "react";
import { Link } from "react-router-dom";
import ServiceTypeSelection from "@/components/host/ServiceTypeSelection";
import HomeListingForm from "@/components/host/HomeListingForm";
import ExperienceListingForm from "@/components/host/ExperienceListingForm";
import ServiceListingForm from "@/components/host/ServiceListingForm";
import { Button } from "@/components/ui/button";
import { LayoutDashboard, Wallet, Users } from "lucide-react";

const Host = () => {

    const [selectedService, setSelectedService] = useState(null);

    const handleServiceSelect = (type) => {
        setSelectedService(type);
    };

    const handleBack = () => {
        setSelectedService(null);
    };

    return (
        <div className="min-h-screen bg-background">
            {/* Dashboard Link for hosts */}
            {!selectedService && (
                <div className="flex ">
                    <div className="container max-w-7xl mx-auto px-4 py-4 text-center">
                        <Link to="/host/dashboard">
                            <Button variant="outline" className="gap-2">
                                <LayoutDashboard className="w-4 h-4" />
                                View Dashboard
                            </Button>
                        </Link>
                    </div>
                    <div className="container max-w-7xl mx-auto px-4 py-4 text-center">
                        <Link to="/host/wallet">
                            <Button variant="outline" className="gap-2">
                                <Wallet className="w-4 h-4" />
                                View Wallet
                            </Button>
                        </Link>
                    </div>
                    <div className="container max-w-7xl mx-auto px-4 py-4 text-center">
                        <Link to="/host/guests">
                            <Button variant="outline" className="gap-2">
                                <Users className="w-4 h-4" />
                                Your Guests
                            </Button>
                        </Link>
                    </div>
                </div>
            )}

            {!selectedService ? (
                <ServiceTypeSelection onSelect={handleServiceSelect} />
            ) : selectedService === "home" ? (
                <HomeListingForm onBack={handleBack} />
            ) : selectedService === "experience" ? (
                <ExperienceListingForm onBack={handleBack} />
            ) : selectedService === "service" ? (
                <ServiceListingForm onBack={handleBack} />
            ) : null}
        </div>
    );
};

export default Host;
