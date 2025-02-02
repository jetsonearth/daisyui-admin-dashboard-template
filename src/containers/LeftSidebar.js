import SidebarRoutes from '../routes/sidebar'
import { useLocation } from 'react-router-dom'
import { useState } from 'react'
import { Sidebar, SidebarBody, SidebarLink } from '../components/ui/sidebar'
import XMarkIcon from '@heroicons/react/24/outline/XMarkIcon'
import { useDispatch } from 'react-redux'
import Logout from '../components/Logout'

function LeftSidebar() {
    const location = useLocation()
    const [open, setOpen] = useState(true)
    const routes = SidebarRoutes()
    console.log('Routes after assignment:', routes, 'Type:', typeof routes);

    return (
        <div className="drawer-side z-30">
            <label htmlFor="left-sidebar-drawer" className="drawer-overlay"></label> 
            <Sidebar open={open} setOpen={setOpen}>
                <SidebarBody className="justify-between gap-10">
                    <div className="flex flex-col flex-1 overflow-y-auto overflow-x-hidden">
                        <SidebarLink
                            link={{
                                label: 'MetricFlow',
                                path: '/app/dashboard',
                                icon: <div className="h-6 w-6 bg-primary rounded-br-lg rounded-tr-sm rounded-tl-lg rounded-bl-sm flex-shrink-0" />
                            }}
                            className="mb-2 font-semibold text-xl"
                        />
                        <div className="flex flex-col gap-2">
                            {routes.map((route, k) => (
                                <SidebarLink
                                    key={k}
                                    link={{
                                        label: route.name,
                                        path: route.path,
                                        icon: route.icon
                                    }}
                                    isActive={location.pathname === route.path}
                                />
                            ))}
                        </div>
                        {/* Logout at the bottom */}
                        <div className="mt-auto">
                            <Logout compact={false} />
                        </div>
                    </div>
                </SidebarBody>
            </Sidebar>
        </div>
    )
}

export default LeftSidebar